import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { AuthProvider } from '../../../contexts/AuthContext';
import { UepProvider } from '../../../contexts/UepContext';
import { authService } from '../../../services/authService';
import { GoogleOAuthProvider } from '@react-oauth/google';

describe('LoginPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  const renderLoginPage = (initialState?: Record<string, unknown>) => {
    return render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: initialState }]}>
        <AuthProvider>
          <UepProvider>
            <GoogleOAuthProvider clientId="test-client-id">
              <LoginPage />
            </GoogleOAuthProvider>
          </UepProvider>
        </AuthProvider>
      </MemoryRouter>
    );
  };

  const openEmailStep = () => {
    fireEvent.click(screen.getByRole('button', { name: /entrar com e-mail e senha/i }));
  };

  it('deve exibir tela inicial de boas-vindas sem campos de e-mail e senha', () => {
    renderLoginPage();

    expect(screen.getByTestId('login-map-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('login-organic-waves')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Terrarium' })).toBeInTheDocument();
    expect(screen.getByText('Gestão de UEPs - Vegetais')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /bem-vindo ao terrarium!/i })).toBeInTheDocument();
    expect(
      screen.getByText('Acesse com sua conta institucional do IFPE')
    ).toBeInTheDocument();

    const googleText = screen.getByText('Continuar com Google');
    const dividerOu = screen.getByText('OU');
    const emailOptionBtn = screen.getByRole('button', { name: /entrar com e-mail e senha/i });

    expect(
      googleText.compareDocumentPosition(dividerOu) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      dividerOu.compareDocumentPosition(emailOptionBtn) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /criar conta/i })).not.toBeInTheDocument();
  });

  it('deve revelar os campos de e-mail e senha sob demanda e permitir voltar preservando o e-mail', () => {
    renderLoginPage();

    openEmailStep();

    const emailInput = screen.getByLabelText('E-mail');
    const senhaInput = screen.getByLabelText('Senha');

    expect(emailInput).toBeInTheDocument();
    expect(senhaInput).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^entrar$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /esqueceu a senha\?/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );

    expect(senhaInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /mostrar senha/i }));
    expect(senhaInput).toHaveAttribute('type', 'text');

    fireEvent.change(emailInput, { target: { value: 'isabela@ifpe.edu.br' } });
    fireEvent.click(screen.getByRole('button', { name: /voltar/i }));

    expect(screen.getByRole('heading', { name: /bem-vindo ao terrarium!/i })).toBeInTheDocument();
    expect(
      screen.getByText('Acesse com sua conta institucional do IFPE')
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();

    openEmailStep();
    expect(screen.getByLabelText('E-mail')).toHaveValue('isabela@ifpe.edu.br');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
  });

  it('deve exibir erro institucional quando a autenticação falhar e manter estado de loading controlado', async () => {
    let rejectLogin!: (reason?: unknown) => void;
    vi.spyOn(authService, 'login').mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectLogin = reject;
        })
    );

    renderLoginPage();
    openEmailStep();

    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'usuario@gmail.com' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'SenhaInvalida123' },
    });

    const submitBtn = screen.getByRole('button', { name: /^entrar$/i });
    fireEvent.click(submitBtn);

    expect(submitBtn).toBeDisabled();

    rejectLogin(new Error('Use uma conta institucional do IFPE.'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Use uma conta institucional do IFPE.'
    );
    expect(screen.getByRole('button', { name: /^entrar$/i })).not.toBeDisabled();
  });

  it('deve exibir mensagem de erro se tentar enviar formulário vazio', async () => {
    renderLoginPage();
    openEmailStep();

    const submitBtn = screen.getByRole('button', { name: /^entrar$/i });
    fireEvent.click(submitBtn);

    expect(
      await screen.findByText('Por favor, preencha todos os campos.')
    ).toBeInTheDocument();
  });

  it('deve chamar o login com sucesso ao preencher credenciais válidas', async () => {
    vi.spyOn(authService, 'login').mockResolvedValue({
      token: 'mock-jwt-token',
      nome: 'Isabela Santos',
      email: 'isabela@ifpe.edu.br',
      uep: 'olericultura',
    });

    renderLoginPage();
    openEmailStep();

    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'isabela@ifpe.edu.br' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: '123456' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));

    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith({
        email: 'isabela@ifpe.edu.br',
        senha: '123456',
      });
    });
  });

  it('não deve exibir seletor nem link de troca de UEP na tela de login', () => {
    renderLoginPage();

    expect(screen.queryByRole('link', { name: /trocar uep/i })).not.toBeInTheDocument();
  });
});
