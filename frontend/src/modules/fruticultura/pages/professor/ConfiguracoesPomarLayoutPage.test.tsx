import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfiguracoesPomarLayoutPage } from './ConfiguracoesPomarLayoutPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { UepProvider } from '../../../../contexts/UepContext';
import {
  fruticulturaService,
  FruticulturaConflictError,
} from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';
import { QuadraPomarApi, TerrenoPomarApi } from '../../../../types/fruticultura';

const TERRENO_PADRAO: TerrenoPomarApi = {
  uep: 'fruticultura',
  nomeArea: 'UEP Fruticultura - Pomar Experimental',
  largura: 160,
  comprimento: 135,
  origemX: 0,
  origemZ: 0,
  espacamentoGrade: 1,
  tipoFormato: 'RETANGULAR',
  areaTotalM2: 21600,
  versao: 1,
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

const QUADRA_BANANA: QuadraPomarApi = {
  id: 'banana',
  codigo: 'BA',
  nome: 'Banana',
  uep: 'fruticultura',
  tipo: 'fruteira',
  tipoFruteira: 'banana',
  culturas: ['Banana'],
  origemXPx: 461,
  origemYPx: 58,
  colunas: 17,
  linhas: 4,
  passoXPx: 24.7,
  passoYPx: 22.8,
  larguraPx: 24,
  alturaPx: 21,
  rotacaoGraus: -3,
  ativo: true,
  versao: 3,
  plantas: [],
  responsaveis: [],
  podeEditar: true,
};

describe('ConfiguracoesPomarLayoutPage - Editor de Layout com Rascunho e Salvar Explícito', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(fruticulturaService, 'obterTerreno').mockResolvedValue(TERRENO_PADRAO);
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruticultura',
        nome: 'Profª. Isabela França',
        email: 'isabela.franca.lima@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
  });

  const renderComponent = (initialEntry = '/fruticultura/professor/configuracoes') =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <UepProvider>
          <ConfiguracoesPomarLayoutPage />
        </UepProvider>
      </MemoryRouter>
    );

  it('deve exibir estado de carregamento enquanto busca quadras na API', () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockReturnValue(new Promise(() => {}));

    renderComponent();

    expect(screen.getByText(/carregando layout do pomar/i)).toBeInTheDocument();
  });

  it('deve exibir cabeçalho padronizado com Salvar (desabilitado sem alterações), Nova Quadra e botão Editar Terreno, sem Ver Pomar 3D nem Recarregar do servidor', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      QUADRA_EQUIPAMENTO,
      QUADRA_BANANA,
    ]);

    renderComponent();

    expect(await screen.findByText(/inspetor da quadra/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /nova quadra/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /configurar tamanho real do terreno/i })).toHaveTextContent(
      /terreno: 160m × 135m/i
    );
    expect(screen.queryByRole('button', { name: /ver pomar 3d/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /recarregar do servidor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /restaurar padrão/i })).not.toBeInTheDocument();
  });

  it('deve exibir estado vazio sem fallback para localStorage quando API retorna []', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);

    renderComponent();

    expect(await screen.findByText(/nenhuma quadra cadastrada no pomar/i)).toBeInTheDocument();
    expect(screen.queryByText(/banana/i)).not.toBeInTheDocument();
  });

  it('deve exibir estado 403 e permitir retry em erro de rede', async () => {
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockRejectedValueOnce(new ApiError('Somente professores de Fruticultura', 403))
      .mockResolvedValueOnce([QUADRA_BANANA]);

    renderComponent();

    expect(await screen.findByText(/acesso negado à configuração do pomar/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/inspetor da quadra/i)).toBeInTheDocument();
    });
  });

  it('deve adicionar nova quadra no rascunho, validar código duplicado e só persistir ao clicar em Salvar', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([QUADRA_BANANA]);
    const criarSpy = vi.spyOn(fruticulturaService, 'criarQuadra').mockResolvedValue({
      ...QUADRA_BANANA,
      id: 'q-acerola',
      codigo: 'AC1',
      nome: 'Acerola Norte',
      culturas: ['Acerola'],
      versao: 0,
    });

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    fireEvent.click(screen.getByRole('button', { name: /nova quadra/i }));
    fireEvent.change(screen.getByLabelText(/código/i), { target: { value: 'BA' } });
    fireEvent.change(screen.getByLabelText(/nome da quadra/i), { target: { value: 'Acerola Norte' } });
    fireEvent.change(screen.getByLabelText(/culturas plantadas/i), { target: { value: 'Acerola' } });
    fireEvent.click(screen.getByRole('button', { name: /adicionar quadra/i }));

    expect(await screen.findByText(/já existe uma quadra ativa com o código informado/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/código/i), { target: { value: 'AC1' } });
    fireEvent.click(screen.getByRole('button', { name: /adicionar quadra/i }));

    // Ainda não chamou a API antes de clicar em Salvar
    expect(criarSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/alterações salvas com sucesso/i)).toBeInTheDocument();
    });
  });

  it('deve validar passo=0 conforme colunas/linhas e persistir edição somente ao clicar em Salvar', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      QUADRA_EQUIPAMENTO,
      QUADRA_BANANA,
    ]);
    const atualizarSpy = vi.spyOn(fruticulturaService, 'atualizarQuadra').mockResolvedValue({
      ...QUADRA_EQUIPAMENTO,
      nome: 'Sala Central',
      versao: 2,
    });

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    fireEvent.click(screen.getAllByRole('button', { name: /lista detalhada/i })[0]);
    fireEvent.click(screen.getAllByTitle(/editar quadra/i)[0]);

    // Passo=0 com colunas=1 e linhas=1 deve ser aceito no rascunho
    fireEvent.change(screen.getByLabelText(/nome da quadra/i), { target: { value: 'Sala Central' } });
    fireEvent.click(screen.getByRole('button', { name: /aplicar alterações/i }));

    expect(atualizarSpy).not.toHaveBeenCalled();

    // Tenta editar Banana (colunas=17) com passoX=0 -> bloqueado localmente
    fireEvent.click(screen.getAllByTitle(/editar quadra/i)[1]);
    fireEvent.change(screen.getByLabelText(/passo x/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /aplicar alterações/i }));

    expect(
      await screen.findByText(/passo x deve ser maior que zero quando houver mais de 1 coluna/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /cancelar/i }));
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(atualizarSpy).toHaveBeenCalledTimes(1);
      expect(atualizarSpy).toHaveBeenCalledWith(
        'sala-equipamento',
        expect.objectContaining({
          nome: 'Sala Central',
          passoXPx: 0,
          passoYPx: 0,
          versao: 1,
        })
      );
    });
  });

  it('deve tratar CONFLITO_VERSAO ao salvar e oferecer botão para recarregar layout atual', async () => {
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockResolvedValue([QUADRA_BANANA]);
    vi.spyOn(fruticulturaService, 'atualizarQuadra').mockRejectedValue(
      new FruticulturaConflictError(
        'O recurso foi alterado por outra sessão. Recarregue os dados.',
        null,
        'CONFLITO_VERSAO'
      )
    );

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    fireEvent.click(screen.getByRole('button', { name: /editar plantações & geometria/i }));
    fireEvent.change(screen.getByLabelText(/nome da quadra/i), { target: { value: 'Banana v2' } });
    fireEvent.click(screen.getByRole('button', { name: /aplicar alterações/i }));

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    expect(await screen.findByText(/alterado por outra sessão/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /recarregar layout atual/i }));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('deve manter arrasto em rascunho sem chamar a API até clicar em Salvar e permitir descartar', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([QUADRA_BANANA]);
    const atualizarSpy = vi.spyOn(fruticulturaService, 'atualizarQuadra').mockResolvedValue({
      ...QUADRA_BANANA,
      origemXPx: 0,
      origemYPx: 0,
      versao: 4,
    });

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    const svg = screen.getByTestId('pomar-layout-svg');
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 850,
      right: 1000,
      bottom: 850,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const quadraEl = screen.getByTestId('quadra-svg-banana');
    fireEvent.mouseDown(quadraEl, { clientX: 500, clientY: 120 });
    fireEvent.mouseMove(svg, { clientX: -200, clientY: -200 });
    fireEvent.mouseUp(svg);

    // Arrastar NÃO chama atualizarQuadra automaticamente
    expect(atualizarSpy).not.toHaveBeenCalled();
    expect(screen.getByText('0, 0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeEnabled();

    // Descartar restaura posição original (461, 58)
    fireEvent.click(screen.getByRole('button', { name: /descartar/i }));
    expect(screen.getByText('461, 58')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeDisabled();

    // Arrasta novamente e agora clica em Salvar
    fireEvent.mouseDown(quadraEl, { clientX: 500, clientY: 120 });
    fireEvent.mouseMove(svg, { clientX: -200, clientY: -200 });
    fireEvent.mouseUp(svg);

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(atualizarSpy).toHaveBeenCalledWith(
        'banana',
        expect.objectContaining({
          origemXPx: 0,
          origemYPx: 0,
          versao: 3,
        })
      );
    });
  });

  it('deve editar tamanho do terreno, girar 90°, duplicar e excluir somente após clicar em Salvar', async () => {
    const quadraComResponsavel: QuadraPomarApi = {
      ...QUADRA_BANANA,
      responsaveis: [
        {
          id: 'al-1',
          nome: 'Maria Estudante',
          email: 'maria@discente.ifpe.edu.br',
        },
      ],
    };
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      QUADRA_EQUIPAMENTO,
      quadraComResponsavel,
    ]);
    const removerSpy = vi.spyOn(fruticulturaService, 'removerQuadra').mockResolvedValue(undefined);
    const atualizarTerrenoSpy = vi.spyOn(fruticulturaService, 'atualizarTerreno').mockResolvedValue({
      ...TERRENO_PADRAO,
      largura: 180,
      comprimento: 150,
      areaTotalM2: 27000,
      versao: 2,
    });
    const atualizarSpy = vi.spyOn(fruticulturaService, 'atualizarQuadra').mockResolvedValue({
      ...quadraComResponsavel,
      rotacaoGraus: 87,
      versao: 4,
    });
    const criarSpy = vi.spyOn(fruticulturaService, 'criarQuadra').mockResolvedValue({
      ...quadraComResponsavel,
      id: 'banana-copia',
      codigo: 'BA2',
      nome: 'Banana (Cópia)',
      origemXPx: 489,
      origemYPx: 86,
      rotacaoGraus: 87,
      versao: 0,
      responsaveis: [],
    });

    renderComponent();
    expect(await screen.findByText(/inspetor da quadra/i)).toBeInTheDocument();

    // 1. Excluir Sala de Equipamento (selecionada inicialmente) no rascunho
    fireEvent.click(screen.getByRole('button', { name: /excluir quadra/i }));
    fireEvent.click(screen.getByRole('button', { name: /sim, excluir/i }));
    expect(removerSpy).not.toHaveBeenCalled();

    // 2. Agora Banana está selecionada -> exibe responsável, gira 90° e duplica no rascunho
    expect(screen.getByText(/maria estudante/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /girar 90°/i }));
    fireEvent.click(screen.getByRole('button', { name: /duplicar/i }));
    expect(atualizarSpy).not.toHaveBeenCalled();
    expect(criarSpy).not.toHaveBeenCalled();

    // 3. Editar dimensões do terreno no rascunho
    fireEvent.click(screen.getByRole('button', { name: /configurar tamanho real do terreno/i }));
    fireEvent.change(screen.getByLabelText(/largura \(m\)/i), { target: { value: '180' } });
    fireEvent.change(screen.getByLabelText(/comprimento \(m\)/i), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: /aplicar dimensões/i }));
    expect(atualizarTerrenoSpy).not.toHaveBeenCalled();

    // 4. Salvar tudo em um clique
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(removerSpy).toHaveBeenCalledWith('sala-equipamento');
      expect(atualizarTerrenoSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          largura: 180,
          comprimento: 150,
          versao: 1,
        })
      );
      expect(atualizarSpy).toHaveBeenCalledWith(
        'banana',
        expect.objectContaining({
          rotacaoGraus: 87,
          versao: 3,
        })
      );
      expect(criarSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          codigo: 'BA2',
          nome: 'Banana (Cópia)',
          origemXPx: 489,
          origemYPx: 86,
        })
      );
      expect(screen.getByText(/alterações salvas com sucesso/i)).toBeInTheDocument();
    });
  });
});