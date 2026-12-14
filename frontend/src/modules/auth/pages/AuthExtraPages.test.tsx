import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TrocaSenhaInicialPage } from './TrocaSenhaInicialPage';
import { MfaChallengePage } from './MfaChallengePage';
import { AccountSecurityPage } from './AccountSecurityPage';
import { AcceptInvitationPage } from './AcceptInvitationPage';
import * as AuthContextModule from '../../../contexts/AuthContext';
import * as UepContextModule from '../../../contexts/UepContext';
import { authService } from '../../../services/authService';
import { invitationService } from '../../../services/invitationService';
import { ApiError } from '../../../services/apiClient';

vi.mock('../components/AuthLayout', () => ({
  AuthLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe('Auth Pages Coverage Suite (TrocaSenha, MFA, Security, Invitation)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('TrocaSenhaInicialPage', () => {
    it('redireciona para /login quando trocaSenhaObrigatoria é falso', () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { token: 't', nome: 'U', email: 'u@ifpe.edu.br', role: 'PROFESSOR', trocaSenhaObrigatoria: false },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
        logout: vi.fn(),
      });

      render(
        <MemoryRouter initialEntries={['/troca-senha-inicial']}>
          <Routes>
            <Route path="/troca-senha-inicial" element={<TrocaSenhaInicialPage />} />
            <Route path="/login" element={<div>Login Destino</div>} />
          </Routes>
        </MemoryRouter>
      );
      expect(screen.getByText('Login Destino')).toBeInTheDocument();
    });

    it('valida senhas curtas, divergentes, erro da API e sucesso na troca inicial', async () => {
      const logout = vi.fn();
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { token: 't', nome: 'U', email: 'u@ifpe.edu.br', role: 'PROFESSOR', trocaSenhaObrigatoria: true },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
        logout,
      });

      const changeSpy = vi.spyOn(authService, 'changeInitialPassword')
        .mockRejectedValueOnce(new Error('Senha atual incorreta'))
        .mockResolvedValueOnce(undefined);

      render(
        <MemoryRouter initialEntries={['/troca-senha-inicial']}>
          <Routes>
            <Route path="/troca-senha-inicial" element={<TrocaSenhaInicialPage />} />
            <Route path="/login" element={<div>Login Pos Troca</div>} />
          </Routes>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByLabelText(/senha atual/i), { target: { value: 'Old123!' } });
      fireEvent.change(screen.getByLabelText(/^nova senha$/i), { target: { value: '123' } });
      fireEvent.change(screen.getByLabelText(/confirme a nova senha/i), { target: { value: '123' } });
      fireEvent.submit(screen.getByRole('button', { name: /trocar senha/i }).closest('form')!);
      expect(await screen.findByRole('alert')).toHaveTextContent(/ao menos 6 caracteres/i);

      fireEvent.change(screen.getByLabelText(/^nova senha$/i), { target: { value: 'NovaSenha1!' } });
      fireEvent.change(screen.getByLabelText(/confirme a nova senha/i), { target: { value: 'Diferente1!' } });
      fireEvent.submit(screen.getByRole('button', { name: /trocar senha/i }).closest('form')!);
      expect(await screen.findByRole('alert')).toHaveTextContent(/não coincidem/i);

      fireEvent.change(screen.getByLabelText(/confirme a nova senha/i), { target: { value: 'NovaSenha1!' } });
      fireEvent.submit(screen.getByRole('button', { name: /trocar senha/i }).closest('form')!);
      expect(await screen.findByRole('alert')).toHaveTextContent('Senha atual incorreta');

      fireEvent.submit(screen.getByRole('button', { name: /trocar senha/i }).closest('form')!);
      expect(await screen.findByText('Login Pos Troca')).toBeInTheDocument();
      expect(changeSpy).toHaveBeenCalledTimes(2);
      expect(logout).toHaveBeenCalled();
    });
  });

  describe('MfaChallengePage', () => {
    it('valida token ausente, código vazio, erro da API e sucesso redirecionando por perfil/UEP', async () => {
      const completeMfaLogin = vi.fn()
        .mockRejectedValueOnce(new Error('Código inválido'))
        .mockResolvedValueOnce({ token: 'jwt', nome: 'Prof', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR', uep: 'fruticultura' });
      const setSelectedUep = vi.fn();
      const clearSelectedUep = vi.fn();

      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin,
        logout: vi.fn(),
      });
      vi.spyOn(UepContextModule, 'useUep').mockReturnValue({
        selectedUep: null,
        setSelectedUep,
        clearSelectedUep,
      } as never);

      // Sem challengeToken
      const { unmount } = render(
        <MemoryRouter initialEntries={['/mfa-challenge']}>
          <MfaChallengePage />
        </MemoryRouter>
      );
      fireEvent.click(screen.getByRole('button', { name: /confirmar e entrar/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/ausente ou expirado/i);
      unmount();

      // Com challengeToken
      render(
        <MemoryRouter initialEntries={[{ pathname: '/mfa-challenge', state: { challengeToken: 'chal-1' } }]}>
          <Routes>
            <Route path="/mfa-challenge" element={<MfaChallengePage />} />
            <Route path="/fruticultura/professor/pomar" element={<div>Pomar Destino</div>} />
          </Routes>
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: /confirmar e entrar/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/informe o código/i);

      fireEvent.change(screen.getByLabelText(/código de verificação/i), { target: { value: '123456' } });
      fireEvent.click(screen.getByRole('button', { name: /confirmar e entrar/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido');

      fireEvent.click(screen.getByRole('button', { name: /confirmar e entrar/i }));
      expect(await screen.findByText('Pomar Destino')).toBeInTheDocument();
      expect(setSelectedUep).toHaveBeenCalledWith('fruticultura');
    });
  });

  describe('AccountSecurityPage', () => {
    it('executa fluxo de setup, ativação, cópia de códigos e desativação de 2FA com menu padrão', async () => {
      const logout = vi.fn();
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { token: 't', nome: 'Prof', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR', uep: 'olericultura' },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
        logout,
      });
      vi.spyOn(authService, 'getMfaStatus').mockResolvedValueOnce({ enabled: false });
      vi.spyOn(authService, 'startMfaSetup').mockResolvedValueOnce({
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri: 'otpauth://totp/Terrarium',
        qrCodeSvg: '<svg></svg>',
      } as never);
      vi.spyOn(authService, 'enableMfa').mockResolvedValueOnce({
        recoveryCodes: ['AAAA-BBBB-CCCC-DDDD'],
      });
      Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });

      render(
        <MemoryRouter initialEntries={['/account/security']}>
          <Routes>
            <Route path="/account/security" element={<AccountSecurityPage />} />
            <Route path="/login" element={<div>Login Page</div>} />
          </Routes>
        </MemoryRouter>
      );

      expect(await screen.findByRole('button', { name: /configurar autenticador/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /voltar/i })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /abrir menu de navegação/i }));
      expect(screen.getByText(/Módulos do Terrarium/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /configurar autenticador/i }));
      expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/código de seis dígitos/i), { target: { value: '123456' } });
      fireEvent.click(screen.getByRole('button', { name: /ativar 2fa/i }));

      expect(await screen.findByText('AAAA-BBBB-CCCC-DDDD')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /copiar códigos/i }));
      expect(await screen.findByText(/códigos copiados/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /já salvei/i }));
      expect(await screen.findByText('Login Page')).toBeInTheDocument();
      expect(logout).toHaveBeenCalled();
    });

    it('permite desativar 2FA quando já está ativo', async () => {
      const logout = vi.fn();
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { token: 't', nome: 'Prof', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR', uep: 'fruticultura' },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
        logout,
      });
      vi.spyOn(authService, 'getMfaStatus').mockResolvedValueOnce({ enabled: true });
      vi.spyOn(authService, 'disableMfa').mockResolvedValueOnce(undefined);

      render(
        <MemoryRouter initialEntries={['/account/security']}>
          <Routes>
            <Route path="/account/security" element={<AccountSecurityPage />} />
            <Route path="/login" element={<div>Login Desativado</div>} />
          </Routes>
        </MemoryRouter>
      );

      expect(await screen.findByText(/2fa está ativado/i)).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText(/código totp ou de recuperação/i), { target: { value: '123456' } });
      fireEvent.click(screen.getByRole('button', { name: /desativar 2fa/i }));

      expect(await screen.findByText('Login Desativado')).toBeInTheDocument();
      expect(logout).toHaveBeenCalled();
    });
  });

  describe('AcceptInvitationPage', () => {
    it('exibe erro sem token e conclui aceite com validações e alternância de visibilidade', async () => {
      const { unmount } = render(
        <MemoryRouter initialEntries={['/aceitar-convite']}>
          <AcceptInvitationPage />
        </MemoryRouter>
      );
      expect(screen.getByRole('alert')).toHaveTextContent(/link de convite está incompleto/i);
      unmount();

      vi.spyOn(invitationService, 'acceptProfessorInvitation')
        .mockRejectedValueOnce(new ApiError('Expirado', 410))
        .mockResolvedValueOnce({ message: 'Convite aceito!' });

      render(
        <MemoryRouter initialEntries={['/aceitar-convite?token=tok-123']}>
          <Routes>
            <Route path="/aceitar-convite" element={<AcceptInvitationPage />} />
            <Route path="/login" element={<div>Login Aceite</div>} />
          </Routes>
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: /mostrar senha/i }));
      fireEvent.click(screen.getByRole('button', { name: /mostrar confirmação de senha/i }));

      fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: '123' } });
      fireEvent.change(screen.getByLabelText(/confirme sua senha/i), { target: { value: '123' } });
      fireEvent.submit(screen.getByRole('button', { name: /aceitar convite/i }).closest('form')!);
      expect(await screen.findByRole('alert')).toHaveTextContent(/entre 6 e 72 caracteres/i);

      fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'SenhaForte123!' } });
      fireEvent.change(screen.getByLabelText(/confirme sua senha/i), { target: { value: 'OutraSenha123!' } });
      fireEvent.submit(screen.getByRole('button', { name: /aceitar convite/i }).closest('form')!);
      expect((await screen.findAllByRole('alert')).some((el) => /não coincidem/i.test(el.textContent || ''))).toBe(true);

      fireEvent.change(screen.getByLabelText(/confirme sua senha/i), { target: { value: 'SenhaForte123!' } });
      fireEvent.submit(screen.getByRole('button', { name: /aceitar convite/i }).closest('form')!);
      expect(await screen.findByRole('alert')).toHaveTextContent(/inválido, expirou ou já foi utilizado/i);

      fireEvent.submit(screen.getByRole('button', { name: /aceitar convite/i }).closest('form')!);
      expect(await screen.findByText(/sua senha está definida/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /ir para o login/i }));
      expect(await screen.findByText('Login Aceite')).toBeInTheDocument();
    });
  });
});
