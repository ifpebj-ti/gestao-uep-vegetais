import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { PomarPage } from './PomarPage';
import * as AuthContextModule from '../../../contexts/AuthContext';
import { fruticulturaService } from '../../../services/fruticulturaService';
import { ApiError } from '../../../services/apiClient';
import { QuadraPomarApi, TerrenoPomarApi } from '../../../types/fruticultura';
import { QuadraPomar } from '../data/pomarData';

const TERRENO_POMAR: TerrenoPomarApi = {
  uep: 'fruticultura',
  nomeArea: 'UEP Fruticultura - Pomar Experimental',
  largura: 175,
  comprimento: 145,
  origemX: 0,
  origemZ: 0,
  espacamentoGrade: 1,
  tipoFormato: 'RETANGULAR',
  areaTotalM2: 25375,
  versao: 2,
};

vi.mock('../components/PomarMap', async () => {
  const React = await import('react');
  return {
    PomarMap: React.forwardRef(
      (
        {
          quadras,
          terreno,
          onSelectQuadra,
        }: {
          quadras: QuadraPomar[];
          terreno?: TerrenoPomarApi | null;
          onSelectQuadra: (q: QuadraPomar | null) => void;
        },
        _ref: unknown
      ) => (
        <div
          data-testid="pomar-map-mock"
          data-terreno={terreno ? `${terreno.largura}x${terreno.comprimento}` : 'padrao'}
        >
          {quadras.map((q) => (
            <button key={q.id} type="button" onClick={() => onSelectQuadra(q)}>
              Selecionar {q.nome}
            </button>
          ))}
        </div>
      )
    ),
  };
});

const QUADRA_BANANA: QuadraPomarApi = {
  id: 'q-banana',
  codigo: 'BA',
  nome: 'Banana Experimental',
  uep: 'fruticultura',
  tipo: 'fruteira',
  tipoFruteira: 'banana',
  culturas: ['Banana Prata'],
  origemXPx: 461,
  origemYPx: 58,
  colunas: 10,
  linhas: 4,
  passoXPx: 24,
  passoYPx: 22,
  larguraPx: 24,
  alturaPx: 21,
  rotacaoGraus: -3,
  ativo: true,
  versao: 2,
  plantas: [],
  responsaveis: [],
  podeEditar: true,
};

const QUADRA_EQUIPAMENTO: QuadraPomarApi = {
  id: 'sala-equipamento',
  codigo: 'EQ',
  nome: 'Sala de equipamento',
  uep: 'fruticultura',
  tipo: 'equipamento',
  tipoFruteira: 'equipamento',
  culturas: ['Infraestrutura'],
  origemXPx: 318,
  origemYPx: 4,
  colunas: 1,
  linhas: 1,
  passoXPx: 0,
  passoYPx: 0,
  larguraPx: 76,
  alturaPx: 64,
  rotacaoGraus: -5,
  ativo: true,
  versao: 1,
  plantas: [],
  responsaveis: [],
  podeEditar: true,
};

describe('PomarPage - Integração com API de Fruticultura e Permissões', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(fruticulturaService, 'obterTerreno').mockResolvedValue(TERRENO_POMAR);
  });

  const mockAuth = (role: 'PROFESSOR' | 'ALUNO', uep: 'fruticultura' = 'fruticultura') => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: `token-${role.toLowerCase()}`,
        nome: role === 'PROFESSOR' ? 'Profª. Isabela' : 'Aluno Pomar',
        email:
          role === 'PROFESSOR'
            ? 'isabela@belojardim.ifpe.edu.br'
            : 'aluno@discente.ifpe.edu.br',
        role,
        uep,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
  };

  const renderPomarPage = (initialPath = '/fruticultura/professor/pomar') =>
    render(
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/fruticultura/professor/pomar" element={<PomarPage />} />
          <Route path="/fruticultura/aluno/pomar" element={<PomarPage />} />
          <Route
            path="/fruticultura/professor/equipamentos"
            element={<div data-testid="pagina-equipamentos">Sala de Equipamentos</div>}
          />
          <Route
            path="/fruticultura/professor/configuracoes"
            element={<div data-testid="pagina-configuracoes">Configurações do Pomar</div>}
          />
        </Routes>
      </MemoryRouter>
    );

  it('deve exibir estado de carregamento enquanto busca quadras na API', () => {
    mockAuth('PROFESSOR');
    vi.spyOn(fruticulturaService, 'listarQuadras').mockReturnValue(new Promise(() => {}));

    renderPomarPage();

    expect(screen.getByText(/carregando dados do pomar/i)).toBeInTheDocument();
    expect(screen.queryByTestId('pomar-map-mock')).not.toBeInTheDocument();
  });

  it('deve renderizar quadras retornadas pela API e permitir acesso a equipamentos/edição para PROFESSOR', async () => {
    mockAuth('PROFESSOR');
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      QUADRA_BANANA,
      QUADRA_EQUIPAMENTO,
    ]);

    renderPomarPage();

    expect(await screen.findByTestId('pomar-map-mock')).toBeInTheDocument();
    expect(screen.getByTestId('pomar-map-mock')).toHaveAttribute('data-terreno', '175x145');
    expect(screen.getByText(/1 quadras • 40 plantas/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /selecionar banana experimental/i }));
    expect(screen.getByRole('button', { name: /ver mais/i })).toBeInTheDocument();

    fireEvent.click(screen.getByText(/planta baixa \(2d\)/i));
    fireEvent.click(screen.getByText(/nível do solo/i));
    fireEvent.click(screen.getByText(/resetar/i));

    fireEvent.click(screen.getByRole('button', { name: /selecionar sala de equipamento/i }));
    const btnMateriais = screen.getByRole('button', { name: /ver materiais disponíveis/i });
    expect(btnMateriais).toBeInTheDocument();

    fireEvent.click(btnMateriais);
    expect(await screen.findByTestId('pagina-equipamentos')).toBeInTheDocument();
  });

  it('NÃO deve exibir botão de editar nem botão de equipamentos para ALUNO, e só exibir Ver mais na área designada', async () => {
    mockAuth('ALUNO');
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      { ...QUADRA_BANANA, podeEditar: false, responsaveis: [] },
      {
        ...QUADRA_BANANA,
        id: 'q-goiaba',
        codigo: 'GO',
        nome: 'Goiaba Designada',
        podeEditar: false,
        responsaveis: [
          { id: 'a-1', nome: 'Aluno Pomar', email: 'aluno@discente.ifpe.edu.br' },
        ],
      },
      { ...QUADRA_EQUIPAMENTO, podeEditar: false },
    ]);

    renderPomarPage('/fruticultura/aluno/pomar');

    expect(await screen.findByTestId('pomar-map-mock')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /selecionar banana experimental/i }));
    expect(screen.queryByRole('button', { name: /ver mais/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /selecionar goiaba designada/i }));
    expect(screen.getByRole('button', { name: /ver mais/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /selecionar sala de equipamento/i }));
    expect(screen.getByText(/depósito central de materiais/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ver materiais disponíveis/i })).not.toBeInTheDocument();
  });

  it('deve respeitar podeEditar=false vindo do backend mesmo para PROFESSOR', async () => {
    mockAuth('PROFESSOR');
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      { ...QUADRA_BANANA, podeEditar: false },
    ]);

    renderPomarPage();

    expect(await screen.findByTestId('pomar-map-mock')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /selecionar banana experimental/i }));
    expect(screen.queryByRole('button', { name: /ver mais/i })).not.toBeInTheDocument();
  });

  it('deve exibir estado vazio sem recorrer a seeds ou localStorage quando API retorna []', async () => {
    mockAuth('PROFESSOR');
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);

    renderPomarPage();

    expect(await screen.findByText(/nenhuma quadra cadastrada no pomar/i)).toBeInTheDocument();
    expect(screen.queryByTestId('pomar-map-mock')).not.toBeInTheDocument();
  });

  it('deve exibir estado explícito de 403 sem fallback quando backend nega acesso', async () => {
    mockAuth('ALUNO');
    vi.spyOn(fruticulturaService, 'listarQuadras').mockRejectedValue(
      new ApiError('Usuario nao possui acesso a UEP Fruticultura', 403)
    );

    renderPomarPage('/fruticultura/aluno/pomar');

    expect(await screen.findByText(/acesso não autorizado ao pomar/i)).toBeInTheDocument();
    expect(screen.getByText(/usuario nao possui acesso a uep fruticultura/i)).toBeInTheDocument();
    expect(screen.queryByTestId('pomar-map-mock')).not.toBeInTheDocument();
  });

  it('deve exibir erro e permitir retry ao falhar a requisição inicial', async () => {
    mockAuth('PROFESSOR');
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockRejectedValueOnce(new ApiError('Erro de conexão com o servidor', 0, undefined, 'NETWORK_ERROR'))
      .mockResolvedValueOnce([QUADRA_BANANA]);

    renderPomarPage();

    expect(await screen.findByText(/não foi possível carregar o pomar/i)).toBeInTheDocument();
    expect(screen.queryByTestId('pomar-map-mock')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('pomar-map-mock')).toBeInTheDocument();
    });
  });

  it('deve recarregar quadras e terreno silenciosamente no foco da janela sem desmontar o mapa 3D', async () => {
    mockAuth('PROFESSOR');
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockResolvedValueOnce([QUADRA_BANANA])
      .mockResolvedValueOnce([QUADRA_BANANA, QUADRA_EQUIPAMENTO]);
    const terrenoSpy = vi
      .spyOn(fruticulturaService, 'obterTerreno')
      .mockResolvedValueOnce(TERRENO_POMAR)
      .mockResolvedValueOnce({ ...TERRENO_POMAR, largura: 190, comprimento: 155, versao: 3 });

    renderPomarPage();

    expect(await screen.findByTestId('pomar-map-mock')).toHaveAttribute('data-terreno', '175x145');

    fireEvent(window, new Event('focus'));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
      expect(terrenoSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('pomar-map-mock')).toHaveAttribute('data-terreno', '190x155');
    });
  });
});
