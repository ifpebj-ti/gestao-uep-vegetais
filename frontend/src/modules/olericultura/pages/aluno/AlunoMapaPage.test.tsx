import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoMapaPage } from './AlunoMapaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import {
  canteiroLayoutService,
  DIMENSOES_TERRENO_PADRAO,
} from '../../../../services/canteiroLayoutService';
import { turmaService, Turma } from '../../../../services/turmaService';

vi.mock('../../components/TerrariumMap', () => ({
  TerrariumMap: () => <div data-testid="terrarium-map-mock">Mapa 3D Mock</div>,
}));

describe('AlunoMapaPage - Dashboard do Estudante', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(canteiroLayoutService, 'listarCanteiros').mockResolvedValue([
      {
        id: 'c-01',
        codigo: 'C01',
        nome: 'Canteiro 01',
        setor: 'Hortaliças Folhosas',
        tipo: 'hortalica',
        cultura: 'Alface Crespa',
        status: 'em_crescimento',
        statusLabel: 'Em Crescimento',
        statusColor: '#0284c7',
        dataPlantio: '2026-11-01',
        diasPlantio: 10,
        diasPrevistosColheita: 40,
        umidadeSolo: 0,
        temperaturaSolo: '—',
        phSolo: 0,
        areaM2: 8.32,
        irrigacao: '',
        adubacao: '',
        turmaResponsavel: 'Agronomia',
        professorResponsavel: '',
        estudanteLider: 'Estudante IFPE',
        observacoes: '',
        tarefasPendentes: [],
        versao: 0,
        responsaveis: [
          { id: 'aluno-1', nome: 'Estudante IFPE', email: 'aluno@discente.ifpe.edu.br' },
        ],
        posicao: { x: 5, z: -16.5, largura: 5.2, comprimento: 1.6, rotacao: 0 },
      },
    ]);
    vi.spyOn(canteiroLayoutService, 'obterDimensoesTerreno').mockResolvedValue(DIMENSOES_TERRENO_PADRAO);
    const turma: Turma = {
      id: 'turma-agro-2026-1',
      codigo: 'AGRO2026',
      nome: 'Agronomia 2026.1',
      professorId: 'prof-1',
      professorNome: 'Professora da Turma',
      uep: 'olericultura',
      anoSemestre: '2026.1',
      quantidadeAlunos: 1,
      criadaEm: '2026-01-15T12:00:00Z',
    };
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([turma]);
    vi.spyOn(turmaService, 'entrarPorCodigo').mockResolvedValue(turma);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Estudante IFPE',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
  });

  const renderComponent = (initialEntry = '/olericultura/aluno/mapa') =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <AlunoMapaPage />
      </MemoryRouter>
    );

  it('deve renderizar o cabeçalho do aluno, a turma ativa e os canteiros designados vindos da API', async () => {
    renderComponent('/olericultura/aluno/mapa?view=canteiros');

    expect(screen.getByText('Área do Aluno')).toBeInTheDocument();
    expect(screen.getByText(/painel do estudante/i)).toBeInTheDocument();
    expect(screen.getByText(/meus canteiros designados/i)).toBeInTheDocument();
    expect(screen.getByText(/minhas atividades/i)).toBeInTheDocument();
    expect(await screen.findByText('Alface Crespa')).toBeInTheDocument();
    expect(canteiroLayoutService.listarCanteiros).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: /adicionar canteiro/i })).not.toBeInTheDocument();
  });

  it('deve abrir no Mapa 3D com menu flutuante e permitir alternar para Meus Canteiros', async () => {
    renderComponent();

    expect(await screen.findByTestId('terrarium-map-mock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /abrir menu de navegação/i })).toBeInTheDocument();
    expect(screen.getByText(/3D Isométrica/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /abrir menu de navegação/i }));
    fireEvent.click(screen.getByRole('button', { name: /meus canteiros/i }));

    expect(screen.getByText(/meus canteiros designados/i)).toBeInTheDocument();
  });

  it('deve abrir modal de código de turma ao clicar em Trocar e permitir validar novo código', async () => {
    renderComponent('/olericultura/aluno/mapa?view=canteiros');

    const btnTrocar = await screen.findByRole('button', { name: /trocar/i });
    fireEvent.click(btnTrocar);

    expect(screen.getByRole('heading', { name: /digite o código da turma/i })).toBeInTheDocument();

    const inputCodigo = screen.getByLabelText(/código da turma/i);
    fireEvent.change(inputCodigo, { target: { value: 'AGRO2026' } });

    const btnEntrar = screen.getByRole('button', { name: /entrar na turma/i });
    fireEvent.click(btnEntrar);

    await waitFor(() => {
      expect(screen.getByText(/vinculada com sucesso/i)).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /digite o código da turma/i })).not.toBeInTheDocument();
    }, { timeout: 2000 });
  });

  it('não exibe tarefas fictícias quando o servidor/localStorage não retorna tarefas', async () => {
    renderComponent('/olericultura/aluno/mapa?view=canteiros');

    expect(await screen.findByText(/cadastrou tarefas/i)).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });
});
