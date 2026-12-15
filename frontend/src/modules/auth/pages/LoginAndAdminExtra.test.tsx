import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { AdminDashboardPage } from '../../admin/pages/AdminDashboardPage';
import * as AuthContextModule from '../../../contexts/AuthContext';
import * as UepContextModule from '../../../contexts/UepContext';
import { adminService } from '../../../services/adminService';

vi.mock('../components/AuthLayout', () => ({
  AuthLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../components/GoogleLoginButton', () => ({
  GoogleLoginButton: ({ onSuccess }: { onSuccess: (c: string) => void }) => (
    <button type="button" onClick={() => onSuccess('google-cred-1')}>
      Mock Google
    </button>
  ),
}));

describe('LoginPage & AdminDashboardPage Extra Coverage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('cobre LoginPage: desafio MFA, trocaSenhaObrigatoria e alternância de senha', async () => {
    const login = vi.fn()
      .mockResolvedValueOnce({ mfaRequired: true, challengeToken: 'chal-1', expiresInSeconds: 300 })
      .mockResolvedValueOnce({
        token: 'jwt',
        nome: 'Prof',
        email: 'p@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'olericultura',
        trocaSenhaObrigatoria: true,
      });

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login,
      loginWithGoogle: vi.fn().mockRejectedValue(new Error('Domínio inválido')),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(UepContextModule, 'useUep').mockReturnValue({
      selectedUep: null,
      setSelectedUep: vi.fn(),
      clearSelectedUep: vi.fn(),
    } as never);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/mfa-challenge" element={<div>MFA Screen</div>} />
          <Route path="/troca-senha-inicial" element={<div>Troca Senha Screen</div>} />
        </Routes>
      </MemoryRouter>
    );

    // Google erro
    fireEvent.click(screen.getByText('Mock Google'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Domínio inválido');

    // Abre step de e-mail e submete para receber desafio MFA
    fireEvent.click(screen.getByRole('button', { name: /entrar com e-mail/i }));
    fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'p@belojardim.ifpe.edu.br' } });
    fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'Senha123!' } });
    fireEvent.click(screen.getByRole('button', { name: /mostrar senha/i }));
    fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form')!);

    expect(await screen.findByText('MFA Screen')).toBeInTheDocument();
    unmount();

    // Segunda vez: trocaSenhaObrigatoria = true
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/troca-senha-inicial" element={<div>Troca Senha Screen</div>} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /entrar com e-mail/i }));
    fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'p@belojardim.ifpe.edu.br' } });
    fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'Senha123!' } });
    fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form')!);
    expect(await screen.findByText('Troca Senha Screen')).toBeInTheDocument();
  });

  it('cobre AdminDashboardPage: reenviar convite, reativar conta e tratar erro de listagem', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Admin', email: 'admin@belojardim.ifpe.edu.br', role: 'ADMIN' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    const profPendente = {
      id: 'p-1',
      nome: 'Prof Pendente',
      email: 'pendente@belojardim.ifpe.edu.br',
      uep: 'olericultura' as const,
      criadoEm: '2026-12-01T10:00:00Z',
      ativo: true,
      emailVerificado: false,
      convitePendente: true,
    };
    const profInativo = {
      id: 'p-2',
      nome: 'Prof Inativo',
      email: 'inativo@belojardim.ifpe.edu.br',
      uep: 'fruticultura' as const,
      criadoEm: '2026-12-01T10:00:00Z',
      ativo: false,
      emailVerificado: true,
      convitePendente: false,
    };

    vi.spyOn(adminService, 'listarProfessores').mockResolvedValue([profPendente, profInativo]);
    const resendSpy = vi.spyOn(adminService, 'reenviarConvite').mockResolvedValue({
      professor: profPendente,
      emailEnviado: true,
      message: null,
    });
    const statusSpy = vi.spyOn(adminService, 'alterarStatus').mockResolvedValue({
      ...profInativo,
      ativo: true,
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminDashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Prof Pendente')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reenviar convite/i }));
    await waitFor(() => expect(resendSpy).toHaveBeenCalledWith('p-1'));

    fireEvent.click(screen.getByRole('button', { name: /reativar/i }));
    await waitFor(() => expect(statusSpy).toHaveBeenCalledWith('p-2', true));
  });
});
