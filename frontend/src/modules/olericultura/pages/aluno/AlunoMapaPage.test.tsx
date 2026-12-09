import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoMapaPage } from './AlunoMapaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { turmaService, Turma } from '../../../../services/turmaService';
import { canteiroService } from '../../../../services/canteiroService';
import { ApiError } from '../../../../services/apiClient';

vi.mock('../../components/TerrariumMap', () => ({
  TerrariumMap: () => <div data-testid="terrarium-map-mock">Mapa 3D Mock</div>,
}));

const turmaAluno: Turma = {
  id: 'turma-uuid-aluno',
  codigo: 'AB12CD34',
  nome: 'Olericultura 2026.2',
  professorId: 'prof-uuid-1',
  professorNome: 'Docente Olericultura',
  uep: 'olericultura',
  anoSemestre: '2026.2',
  quantidadeAlunos: 2,
  criadaEm: '2026-12-08T10:00:00Z',
};

describe('AlunoMapaPage - Dashboard do Estudante', () => {
  const mockRefreshSession = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    mockRefreshSession.mockReset().mockResolvedValue({
      token: 'token-aluno',
      nome: 'Estudante Teste',
      email: 'estudante@example.test',
      role: 'ALUNO',
      uep: 'olericultura',
    });

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Estudante Teste',
        email: 'estudante@example.test',
        role: 'ALUNO',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      logout: vi.fn(),
      refreshSession: mockRefreshSession,
    });

    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([turmaAluno]);
    vi.spyOn(canteiroService, 'getCanteiros').mockResolvedValue([
      {
        id: 'c-01',
        codigo: 'C01',
        nome: 'Canteiro 01',
        cultura: 'Alface Crespa',
        categoria: 'hortalica',
        turma: 'Olericultura 2026.2',
        dataPlantio: '2026-11-01',
        cicloDias: 40,
        diasPlantio: 20,
        progressoCiclo: 50,
        statusCiclo: 'Em Crescimento',
        responsaveis: [],
      },
    ]);
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <AlunoMapaPage />
      </MemoryRouter>
    );

  it('deve renderizar o cabeçalho do aluno, a turma ativa do backend e os canteiros designados', async () => {
    renderComponent();

    expect(screen.getByText('Área do Aluno')).toBeInTheDocument();
    expect(screen.getByText(/painel do estudante/i)).toBeInTheDocument();
    expect(screen.getByText(/meus canteiros designados/i)).toBeInTheDocument();
    expect(screen.getByText(/minhas atividades/i)).toBeInTheDocument();
    expect(await screen.findByText('AB12CD34')).toBeInTheDocument();
  });

  it('deve permitir alternar para a visualização do Mapa 3D da UEP', async () => {
    renderComponent();
    await screen.findByText('AB12CD34');

    fireEvent.click(screen.getByRole('button', { name: /mapa da uep/i }));
    expect(screen.getByTestId('terrarium-map-mock')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /meus canteiros/i }));
    expect(screen.getByText(/meus canteiros designados/i)).toBeInTheDocument();
  });

  it('deve abrir modal de código de turma ao clicar em Trocar, chamar POST /api/turmas/entrar e atualizar sessão via /api/auth/me', async () => {
    const entrarSpy = vi.spyOn(turmaService, 'entrarPorCodigo').mockResolvedValue(turmaAluno);

    renderComponent();
    await screen.findByText('AB12CD34');

    fireEvent.click(screen.getByRole('button', { name: /trocar/i }));
    expect(screen.getByRole('heading', { name: /digite o código da turma/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/código da turma/i), { target: { value: 'AB12CD34' } });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));

    expect(await screen.findByText(/turma .* vinculada com sucesso/i)).toBeInTheDocument();
    expect(entrarSpy).toHaveBeenCalledWith('AB12CD34');

    await waitFor(() => {
      expect(mockRefreshSession).toHaveBeenCalled();
      expect(screen.queryByRole('heading', { name: /digite o código da turma/i })).not.toBeInTheDocument();
    }, { timeout: 2000 });
  });

  it('deve permitir ao aluno marcar/desmarcar tarefas criadas sem depender de seeds', async () => {
    turmaService.criarTarefa({
      canteiroId: 'c-01',
      turmaId: turmaAluno.id,
      alunoEmail: 'estudante@example.test',
      alunoNome: 'Estudante Teste',
      titulo: 'Conferir gotejamento',
      tipo: 'irrigacao',
    });

    renderComponent();
    await screen.findByText('AB12CD34');

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBeGreaterThan(0);

    const primeira = checkboxes[0] as HTMLInputElement;
    const initialChecked = primeira.checked;

    fireEvent.click(primeira);
    expect(primeira.checked).toBe(!initialChecked);
  });

  it('deve abrir o modal automaticamente apenas quando GET /api/turmas retornar lista vazia válida', async () => {
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getCanteiros').mockResolvedValue([]);

    renderComponent();

    expect(
      await screen.findByRole('heading', { name: /digite o código da turma/i })
    ).toBeInTheDocument();
  });

  it('M-02: não deve abrir EntrarTurmaModal em falha de GET /api/turmas (HTTP 500) e deve permitir tentar novamente', async () => {
    const listarTurmasSpy = vi
      .spyOn(turmaService, 'listarTurmas')
      .mockRejectedValueOnce(new ApiError('Erro interno ao consultar turmas', 500))
      .mockResolvedValueOnce([turmaAluno]);

    renderComponent();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/erro interno ao consultar turmas/i);
    expect(
      screen.queryByRole('heading', { name: /digite o código da turma/i })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(listarTurmasSpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('AB12CD34')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('M-02: deve diferenciar indisponibilidade de /api/canteiros de lista vazia e permitir recarregar', async () => {
    const canteirosSpy = vi
      .spyOn(canteiroService, 'getCanteiros')
      .mockRejectedValueOnce(new TypeError('Serviço de canteiros indisponível'))
      .mockResolvedValueOnce([
        {
          id: 'c-01',
          codigo: 'C01',
          nome: 'Canteiro 01',
          cultura: 'Alface Crespa',
          categoria: 'hortalica',
          turma: 'Olericultura 2026.2',
          dataPlantio: '2026-11-01',
          cicloDias: 40,
          diasPlantio: 20,
          progressoCiclo: 50,
          statusCiclo: 'Em Crescimento',
          responsaveis: [],
        },
      ]);

    renderComponent();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/serviço de canteiros indisponível/i);
    expect(screen.queryByText(/nenhum canteiro vinculado no momento/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(canteirosSpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Alface Crespa')).toBeInTheDocument();
  });
});
