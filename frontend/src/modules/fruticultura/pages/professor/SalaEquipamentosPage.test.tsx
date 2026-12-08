import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { SalaEquipamentosPage } from './SalaEquipamentosPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { UepProvider } from '../../../../contexts/UepContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';
import { EquipamentoPomarApi } from '../../../../types/fruticultura';

const EQUIPAMENTOS_API: EquipamentoPomarApi[] = [
  {
    id: 'eq-1',
    uep: 'fruticultura',
    nome: 'Tesoura de Poda API',
    categoria: 'ferramenta',
    quantidadeTotal: 18,
    quantidadeDisponivel: 15,
    unidade: 'unidades',
    estado: 'excelente',
    localizacao: 'Armário A1 • Prateleira 2',
    ultimaManutencao: '2026-11-10',
    ativo: true,
    versao: 1,
  },
  {
    id: 'eq-2',
    uep: 'fruticultura',
    nome: 'Podador Telescópico API',
    categoria: 'colheita',
    quantidadeTotal: 4,
    quantidadeDisponivel: 1,
    unidade: 'unidades',
    estado: 'necessita_manutencao',
    localizacao: 'Suporte Oeste',
    ultimaManutencao: null,
    ativo: true,
    versao: 2,
  },
];

describe('SalaEquipamentosPage - Leitura Persistida via API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();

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

  const renderComponent = () =>
    render(
      <MemoryRouter initialEntries={['/fruticultura/professor/equipamentos']}>
        <UepProvider>
          <SalaEquipamentosPage />
        </UepProvider>
      </MemoryRouter>
    );

  it('deve exibir estado de carregamento enquanto consulta equipamentos na API', () => {
    vi.spyOn(fruticulturaService, 'listarEquipamentos').mockReturnValue(new Promise(() => {}));

    renderComponent();

    expect(screen.getByText(/carregando inventário de equipamentos/i)).toBeInTheDocument();
  });

  it('deve listar equipamentos da API mapeados para labels/datas BR e permitir busca e filtro por categoria', async () => {
    vi.spyOn(fruticulturaService, 'listarEquipamentos').mockResolvedValue(EQUIPAMENTOS_API);

    renderComponent();

    expect(await screen.findByText('Tesoura de Poda API')).toBeInTheDocument();
    expect(screen.getByText('Podador Telescópico API')).toBeInTheDocument();
    expect(screen.getByText('10/11/2026')).toBeInTheDocument();
    expect(screen.getByText('16')).toBeInTheDocument(); // 15 + 1 unidades disponíveis
    // Não deve exibir itens do antigo seed estático
    expect(screen.queryByText(/caixas plásticas vazadas para colheita/i)).not.toBeInTheDocument();

    // Filtro por categoria
    fireEvent.click(screen.getByRole('button', { name: /^Colheita$/i }));
    expect(screen.getByText('Podador Telescópico API')).toBeInTheDocument();
    expect(screen.queryByText('Tesoura de Poda API')).not.toBeInTheDocument();

    // Limpa categoria e testa busca textual
    fireEvent.click(screen.getByRole('button', { name: /todas as categorias/i }));
    const inputBusca = screen.getByPlaceholderText(/buscar material/i);
    fireEvent.change(inputBusca, { target: { value: 'Armário A1' } });
    expect(screen.getByText('Tesoura de Poda API')).toBeInTheDocument();
    expect(screen.queryByText('Podador Telescópico API')).not.toBeInTheDocument();
  });

  it('deve abrir o menu lateral ao clicar no botão MENU', async () => {
    vi.spyOn(fruticulturaService, 'listarEquipamentos').mockResolvedValue(EQUIPAMENTOS_API);
    renderComponent();

    await screen.findByText('Tesoura de Poda API');
    fireEvent.click(screen.getByRole('button', { name: /abrir menu de navegação do sistema/i }));

    await waitFor(() => {
      expect(screen.getByText(/módulos do pomar/i)).toBeInTheDocument();
      expect(screen.getByText(/mapa do pomar/i)).toBeInTheDocument();
    });
  });

  it('deve exibir estado vazio sem recorrer a seeds quando API retorna []', async () => {
    vi.spyOn(fruticulturaService, 'listarEquipamentos').mockResolvedValue([]);

    renderComponent();

    expect(
      await screen.findByText(/nenhum equipamento cadastrado na sala de equipamentos/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/tesoura de poda profissional/i)).not.toBeInTheDocument();
  });

  it('deve exibir estado 403 sem fallback quando backend nega acesso', async () => {
    vi.spyOn(fruticulturaService, 'listarEquipamentos').mockRejectedValue(
      new ApiError('Somente professores de Fruticultura ou ADMIN podem acessar a Sala de Equipamentos', 403)
    );

    renderComponent();

    expect(await screen.findByText(/acesso negado à sala de equipamentos/i)).toBeInTheDocument();
    expect(screen.queryByText(/tesoura de poda profissional/i)).not.toBeInTheDocument();
  });

  it('deve exibir erro de rede e permitir retry com sucesso', async () => {
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarEquipamentos')
      .mockRejectedValueOnce(new ApiError('Falha de rede', 0, undefined, 'NETWORK_ERROR'))
      .mockResolvedValueOnce(EQUIPAMENTOS_API);

    renderComponent();

    expect(await screen.findByText(/não foi possível carregar os equipamentos/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Tesoura de Poda API')).toBeInTheDocument();
    });
  });
});