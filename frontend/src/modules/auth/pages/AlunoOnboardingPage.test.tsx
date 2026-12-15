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
      completeMfaLogin: vi.fn(),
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

    expect(screen.getByTestId('login-map-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('login-organic-waves')).toBeInTheDocument();
    expect(screen.queryByText(/conhecimento que floresce/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Terrarium' })).not.toBeInTheDocument();
    expect(
      screen.queryByText(/sua uep será confirmada automaticamente pelo servidor/i)
    ).not.toBeInTheDocument();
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

  it('deve redirecionar automaticamente se o aluno autenticado já possuir UEP confirmada', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'jwt-aluno-com-uep',
        nome: 'Estudante Vinculado',
        email: 'estudante@example.test',
        role: 'ALUNO',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: mockLogout,
      refreshSession: mockRefreshSession,
    });

    renderPage();

    expect(await screen.findByTestId('dest-olericultura')).toBeInTheDocument();
  });

  it('deve validar envio vazio e tratar HTTP 400, 422, 500 e erro de rede sem redirecionar', async () => {
    const entrarSpy = vi.spyOn(turmaService, 'entrarPorCodigo');
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /informe o código da turma fornecido pelo professor/i
    );
    expect(entrarSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/código da turma/i), { target: { value: 'AB12CD34' } });

    entrarSpy
      .mockRejectedValueOnce(new ApiError('', 400))
      .mockRejectedValueOnce(new ApiError('Turma encerrada para matrícula', 422))
      .mockRejectedValueOnce(new ApiError('', 500))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const btn = screen.getByRole('button', { name: /entrar na turma/i });

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/código de turma inválido/i);

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/turma encerrada para matrícula/i);

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível concluir o ingresso/i);

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/failed to fetch/i);
    expect(screen.queryByTestId('dest-olericultura')).not.toBeInTheDocument();
  });

  it('SEGURANÇA (Fail-Closed): não redireciona se GET /api/auth/me falhar após vínculo da turma', async () => {
    vi.spyOn(turmaService, 'entrarPorCodigo').mockResolvedValue({
      id: 'turma-uuid-4',
      codigo: 'CD56EF78',
      nome: 'Turma Olericultura',
      professorId: 'prof-uuid-4',
      professorNome: 'Docente',
      uep: 'olericultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 2,
      criadaEm: '2026-12-08T10:00:00Z',
    });
    mockRefreshSession.mockRejectedValueOnce(new Error('Falha ao consultar /api/auth/me'));

    renderPage();

    fireEvent.change(screen.getByLabelText(/código da turma/i), { target: { value: 'CD56EF78' } });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/falha ao consultar \/api\/auth\/me/i);
    expect(screen.queryByTestId('dest-olericultura')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dest-fruticultura')).not.toBeInTheDocument();
  });

  it('usa fallback "Estudante", sanitiza caracteres inválidos, trata erro não-Error e ausência de refreshSession', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'jwt-aluno-sem-nome',
        nome: '',
        email: 'estudante@example.test',
        role: 'ALUNO',
        uep: undefined,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: mockLogout,
      refreshSession: undefined,
    });

    const entrarSpy = vi
      .spyOn(turmaService, 'entrarPorCodigo')
      .mockRejectedValueOnce('falha-desconhecida')
      .mockResolvedValueOnce({
        id: 'turma-uuid-5',
        codigo: 'AB12CD34',
        nome: 'Turma Fruticultura',
        professorId: 'prof-uuid-5',
        professorNome: 'Docente',
        uep: 'fruticultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 1,
        criadaEm: '2026-12-08T10:00:00Z',
      });

    renderPage();

    expect(screen.getByText(/olá,/i)).toHaveTextContent(/olá,\s*estudante\./i);

    const input = screen.getByLabelText(/código da turma/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ab-12!cd@34' } });
    expect(input.value).toBe('AB12CD34');

    const btn = screen.getByRole('button', { name: /entrar na turma/i });

    // Erro rejeitado que não é instância de Error
    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/falha ao validar o código da turma/i);
    expect(entrarSpy).toHaveBeenCalledWith('AB12CD34');

    // Sem refreshSession disponível: falha fechada (não redireciona)
    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível confirmar sua uep/i);
    expect(screen.queryByTestId('dest-fruticultura')).not.toBeInTheDocument();
  });
});
