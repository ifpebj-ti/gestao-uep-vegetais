import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AlunoOnboardingPage } from './AlunoOnboardingPage';
import * as AuthContextModule from '../../../contexts/AuthContext';
import { turmaService } from '../../../services/turmaService';
import { ApiError } from '../../../services/apiClient';

describe('AlunoOnboardingPage - Ingresso por Código de Turma sem UEP Prévia', () => {
  const mockRefreshSession = vi.fn();
  const mockLogout = vi.fn();

  beforeEach(() => {
    vi.restoreAllMocks();
    mockRefreshSession.mockReset();
    mockLogout.mockReset().mockResolvedValue(undefined);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'jwt-aluno-novo',
        nome: 'Estudante Novo',
        email: 'estudante@example.test',
        role: 'ALUNO',
        uep: undefined,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      logout: mockLogout,
      refreshSession: mockRefreshSession,
    });
  });

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/aluno/entrar-turma']}>
        <Routes>
          <Route path="/aluno/entrar-turma" element={<AlunoOnboardingPage />} />
          <Route path="/olericultura/aluno/mapa" element={<div data-testid="dest-olericultura" />} />
          <Route path="/fruticultura/aluno/pomar" element={<div data-testid="dest-fruticultura" />} />
          <Route path="/login" element={<div data-testid="dest-login" />} />
        </Routes>
      </MemoryRouter>
    );

  it('renderiza o formulário de código sem permitir escolha manual de UEP', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: /ingresse na sua turma/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/código da turma/i)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /olericultura|fruticultura/i })).not.toBeInTheDocument();
  });

  it('envia o código para POST /api/turmas/entrar, reconsulta GET /api/auth/me e redireciona para Fruticultura confirmada', async () => {
    const entrarSpy = vi.spyOn(turmaService, 'entrarPorCodigo').mockResolvedValue({
      id: 'turma-uuid-1',
      codigo: 'AB12CD34',
      nome: 'Fruticultura 2026.2',
      professorId: 'prof-uuid-1',
      professorNome: 'Docente Pomar',
      uep: 'fruticultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 1,
      criadaEm: '2026-12-08T10:00:00Z',
    });

    mockRefreshSession.mockResolvedValue({
      token: 'jwt-aluno-novo',
      nome: 'Estudante Novo',
      email: 'estudante@example.test',
      role: 'ALUNO',
      uep: 'fruticultura',
    });

    renderPage();

    fireEvent.change(screen.getByLabelText(/código da turma/i), {
      target: { value: 'ab12cd34' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));

    await waitFor(() => {
      expect(entrarSpy).toHaveBeenCalledWith('AB12CD34');
      expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByTestId('dest-fruticultura')).toBeInTheDocument();
  });

  it('redireciona para Olericultura quando GET /api/auth/me confirmar uep olericultura', async () => {
    vi.spyOn(turmaService, 'entrarPorCodigo').mockResolvedValue({
      id: 'turma-uuid-2',
      codigo: 'ZX98CV76',
      nome: 'Olericultura 2026.2',
      professorId: 'prof-uuid-2',
      professorNome: 'Docente Horta',
      uep: 'olericultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 3,
      criadaEm: '2026-12-08T10:00:00Z',
    });

    mockRefreshSession.mockResolvedValue({
      token: 'jwt-aluno-novo',
      nome: 'Estudante Novo',
      email: 'estudante@example.test',
      role: 'ALUNO',
      uep: 'olericultura',
    });

    renderPage();

    fireEvent.change(screen.getByLabelText(/código da turma/i), {
      target: { value: 'ZX98CV76' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));

    expect(await screen.findByTestId('dest-olericultura')).toBeInTheDocument();
  });

  it('trata código inválido (formato), 404 (não encontrado) e 403 (sem permissão)', async () => {
    const entrarSpy = vi.spyOn(turmaService, 'entrarPorCodigo');
    renderPage();

    // Formato inválido (< 8 caracteres)
    fireEvent.change(screen.getByLabelText(/código da turma/i), { target: { value: 'ABC12' } });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/8 letras ou números/i);
    expect(entrarSpy).not.toHaveBeenCalled();

    // 404 Not Found
    entrarSpy.mockRejectedValueOnce(new ApiError('Turma não encontrada', 404));
    fireEvent.change(screen.getByLabelText(/código da turma/i), { target: { value: 'ZZZZ9999' } });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/não encontrado ou expirado/i);

    // 403 Forbidden
    entrarSpy.mockRejectedValueOnce(new ApiError('Acesso negado', 403));
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/não tem permissão/i);
  });

  it('SEGURANÇA (Fail-Closed): não redireciona se /api/auth/me continuar sem UEP confirmada', async () => {
    vi.spyOn(turmaService, 'entrarPorCodigo').mockResolvedValue({
      id: 'turma-uuid-3',
      codigo: 'QW12ER34',
      nome: 'Turma Teste',
      professorId: 'prof-uuid-3',
      professorNome: 'Docente',
      uep: 'olericultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 1,
      criadaEm: '2026-12-08T10:00:00Z',
    });

    mockRefreshSession.mockResolvedValue({
      token: 'jwt-aluno-novo',
      nome: 'Estudante Novo',
      email: 'estudante@example.test',
      role: 'ALUNO',
      uep: undefined,
    });

    renderPage();

    fireEvent.change(screen.getByLabelText(/código da turma/i), { target: { value: 'QW12ER34' } });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível confirmar sua uep/i);
    expect(screen.queryByTestId('dest-olericultura')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dest-fruticultura')).not.toBeInTheDocument();
  });

  it('permite encerrar sessão com logout e voltar ao login', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /sair da conta/i }));

    await waitFor(() => {
      expect(mockLogout).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByTestId('dest-login')).toBeInTheDocument();
  });
});
