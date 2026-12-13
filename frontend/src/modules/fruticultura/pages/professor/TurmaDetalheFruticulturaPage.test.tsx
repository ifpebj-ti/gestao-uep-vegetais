import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TurmaDetalheFruticulturaPage } from './TurmaDetalheFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { turmaService, TurmaApi } from '../../../../services/turmaService';
import { ApiError } from '../../../../services/apiClient';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('TurmaDetalheFruticulturaPage', () => {
  const turmaDetalhe: TurmaApi = {
    id: 'turma-fruti-10',
    codigo: 'FRUT8811',
    nome: 'Fruticultura Sustentável',
    professorId: 'prof-10',
    professorNome: 'Docente Pomar',
    uep: 'fruticultura',
    anoSemestre: '2026.2',
    quantidadeAlunos: 8,
    criadaEm: '2026-08-20T09:30:00.000Z',
  };

  const mockAuth = (
    overrides?: Partial<NonNullable<ReturnType<typeof AuthContextModule.useAuth>['user']>>
  ) => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Docente Pomar',
        email: 'docente.pomar@exemplo.edu',
        role: 'PROFESSOR',
        uep: 'fruticultura',
        ...overrides,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
  };

  const renderPage = (turmaId = 'turma-fruti-10') =>
    render(
      <MemoryRouter initialEntries={[`/fruticultura/professor/turmas/${turmaId}`]}>
        <Routes>
          <Route
            path="/fruticultura/professor/turmas/:id"
            element={<TurmaDetalheFruticulturaPage />}
          />
        </Routes>
      </MemoryRouter>
    );

  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    mockAuth();
  });

  it('deve renderizar os detalhes da turma e informar ausência de endpoint nominal de discentes', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([turmaDetalhe]);

    renderPage();

    expect(screen.getByText(/carregando detalhes da turma/i)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Fruticultura Sustentável' })).toBeInTheDocument();
    expect(screen.getAllByText('FRUT8811').length).toBeGreaterThan(0);
    expect(screen.getByText('Docente Pomar')).toBeInTheDocument();
    expect(screen.getByText('Discentes Vinculados (8)')).toBeInTheDocument();
    expect(
      screen.getByText(/consulta detalhada de discentes ainda não disponível na api/i)
    ).toBeInTheDocument();
  });

  it('deve copiar o código de acesso nos detalhes da turma', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([turmaDetalhe]);

    renderPage();
    await screen.findByRole('heading', { name: 'Fruticultura Sustentável' });

    fireEvent.click(screen.getByRole('button', { name: /copiar código/i }));
    expect(writeText).toHaveBeenCalledWith('FRUT8811');
    expect(await screen.findByText('Código Copiado!')).toBeInTheDocument();
  });

  it('deve exibir erro de API e permitir recuperação ao tentar novamente', async () => {
    const listarSpy = vi
      .spyOn(turmaService, 'listarTurmasApi')
      .mockRejectedValueOnce(new ApiError('Falha temporária no servidor.', 500))
      .mockResolvedValueOnce([turmaDetalhe]);

    renderPage();

    expect(await screen.findByText(/erro ao carregar turma/i)).toBeInTheDocument();
    expect(screen.getByText(/falha temporária no servidor/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(await screen.findByRole('heading', { name: 'Fruticultura Sustentável' })).toBeInTheDocument();
    expect(listarSpy).toHaveBeenCalledTimes(2);
  });

  it('deve tratar turma inexistente ou pertencente a Olericultura como não encontrada', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([
      { ...turmaDetalhe, id: 'turma-oleri-99', uep: 'olericultura' },
    ]);

    renderPage('turma-oleri-99');

    expect(await screen.findByText(/turma não encontrada/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /voltar para minhas turmas/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/fruticultura/professor/turmas');
  });

  it('SEGURANÇA: deve bloquear acesso se usuário não for PROFESSOR de Fruticultura', () => {
    const listarSpy = vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    mockAuth({ role: 'ALUNO', uep: 'fruticultura' });

    renderPage();

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(listarSpy).not.toHaveBeenCalled();
  });
});
