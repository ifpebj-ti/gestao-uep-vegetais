import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import { authService } from '../services/authService';

const MfaConsumer = () => {
  const { user, completeMfaLogin, loginWithGoogle } = useAuth();
  return (
    <div>
      <span data-testid="user-email">{user?.email || 'anon'}</span>
      <button
        type="button"
        onClick={() => void completeMfaLogin('chal-1', '123456').catch(() => {})}
      >
        Complete MFA
      </button>
      <button
        type="button"
        onClick={() => void loginWithGoogle('cred-1').catch(() => {})}
      >
        Google MFA
      </button>
    </div>
  );
};

describe('AuthContext & authService Extra Coverage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('cobre erros de rede, 429 Retry-After, 401 e 500 em login, loginWithGoogle e verifyMfaLogin', async () => {
    const okCsrf = () =>
      new Response(JSON.stringify({ headerName: 'X-XSRF-TOKEN', token: 'csrf' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    // Network failure
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network down'));
    await expect(authService.login({ email: 'a@b.com', senha: '123' })).rejects.toThrow(/conectar ao servidor/i);
    await expect(authService.loginWithGoogle('tok')).rejects.toThrow(/conectar ao servidor/i);
    await expect(authService.verifyMfaLogin('chal', '123456')).rejects.toThrow(/conectar ao servidor/i);

    // 429 com Retry-After
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/auth/csrf')) return okCsrf();
      return new Response(JSON.stringify({ erro: 'Limite' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '45' },
      });
    });
    await expect(authService.login({ email: 'a@b.com', senha: '123' })).rejects.toThrow(/45 segundos/);
    await expect(authService.loginWithGoogle('tok')).rejects.toThrow(/45 segundos/);

    // 401 / 500
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/auth/csrf')) return okCsrf();
      return new Response(JSON.stringify({ erro: 'Erro servidor' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    await expect(authService.login({ email: 'a@b.com', senha: '123' })).rejects.toThrow('Erro servidor');
    await expect(authService.loginWithGoogle('tok')).rejects.toThrow('Erro servidor');
    await expect(authService.verifyMfaLogin('chal', '000000')).rejects.toThrow('Erro servidor');

    // 401 em loginWithGoogle
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/auth/csrf')) return okCsrf();
      return new Response(JSON.stringify({}), { status: 401 });
    });
    await expect(authService.loginWithGoogle('tok')).rejects.toThrow(/validar sua conta Google/i);

    // verifyMfaLogin sucesso
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/auth/csrf')) return okCsrf();
      return new Response(
        JSON.stringify({ token: 'jwt-mfa', nome: 'Prof', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    const res = await authService.verifyMfaLogin('chal', '123456');
    expect(res.token).toBe('jwt-mfa');
  });

  it('cobre completeMfaLogin e retorno de desafio MFA no loginWithGoogle pelo AuthContext', async () => {
    const validatedUser = {
      token: 'jwt-mfa',
      nome: 'Prof MFA',
      email: 'mfa@belojardim.ifpe.edu.br',
      role: 'PROFESSOR' as const,
      uep: 'olericultura' as const,
    };

    vi.spyOn(authService, 'verifyMfaLogin').mockResolvedValue(validatedUser);
    vi.spyOn(authService, 'validarSessaoAtiva')
      .mockResolvedValueOnce(validatedUser)
      .mockResolvedValueOnce(null);
    vi.spyOn(authService, 'loginWithGoogle').mockResolvedValue({
      mfaRequired: true,
      challengeToken: 'chal-google',
      expiresInSeconds: 300,
    });

    render(
      <AuthProvider>
        <MfaConsumer />
      </AuthProvider>
    );

    fireEvent.click(screen.getByText('Google MFA'));
    fireEvent.click(screen.getByText('Complete MFA'));

    await waitFor(() => {
      expect(screen.getByTestId('user-email')).toHaveTextContent('mfa@belojardim.ifpe.edu.br');
    });

    // Segunda chamada com validação retornando null (falha fail-closed)
    fireEvent.click(screen.getByText('Complete MFA'));
    await waitFor(() => expect(authService.validarSessaoAtiva).toHaveBeenCalledTimes(2));
  });
});
