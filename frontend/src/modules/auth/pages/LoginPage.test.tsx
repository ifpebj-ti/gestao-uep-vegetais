import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { AuthProvider } from '../../../contexts/AuthContext';
import { UepProvider } from '../../../contexts/UepContext';
import { authService, UserSession } from '../../../services/authService';
import { GoogleOAuthProvider } from '@react-oauth/google';
import packageJson from '../../../../package.json';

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
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/fruticultura/professor/pomar" element={<div data-testid="dest-frut-prof-pomar" />} />
                <Route path="/fruticultura/professor/configuracoes" element={<div data-testid="dest-frut-prof-config" />} />
                <Route path="/fruticultura/aluno/pomar" element={<div data-testid="dest-frut-aluno-pomar" />} />
                <Route path="/fruticultura/aluno/equipamentos" element={<div data-testid="dest-frut-aluno-equip" />} />
                <Route path="/olericultura/professor/mapa" element={<div data-testid="dest-oleri-prof-mapa" />} />
                <Route path="/olericultura/aluno/mapa" element={<div data-testid="dest-oleri-aluno-mapa" />} />
                <Route path="/aluno/entrar-turma" element={<div data-testid="dest-aluno-onboarding" />} />
                <Route path="/admin" element={<div data-testid="dest-admin" />} />
              </Routes>
            </GoogleOAuthProvider>
          </UepProvider>
        </AuthProvider>
      </MemoryRouter>
    );
  };

  const openEmailStep = () => {
    fireEvent.click(screen.getByRole('button', { name: /entrar com e-mail e senha/i }));
  };

  const mockSuccessfulLogin = (session: UserSession) => {
    vi.spyOn(authService, 'login').mockResolvedValue(session);
    vi.spyOn(authService, 'validarSessaoAtiva').mockResolvedValue(session);
  };

  const submitCredentials = (email: string, senha = 'Password123!') => {
    if (!screen.queryByLabelText('E-mail')) {
      openEmailStep();
    }
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: email } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: senha } });
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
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
    expect(screen.queryByRole('link', { name: /crie aqui/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/ainda não tem uma conta/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/terrarium v0\.1\.6/i)).not.toBeInTheDocument();
    expect(screen.queryByText(`Terrarium v${packageJson.version}`)).not.toBeInTheDocument();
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
    mockSuccessfulLogin({
      token: 'mock-jwt-token',
      nome: 'Isabela Santos',
      email: 'isabela@ifpe.edu.br',
      role: 'PROFESSOR',
      uep: 'olericultura',
    });

    renderLoginPage();
    submitCredentials('isabela@ifpe.edu.br', '123456');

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

  it('deve ignorar fromPath de Olericultura ao logar como PROFESSOR de Fruticultura', async () => {
    mockSuccessfulLogin({
      token: 'mock-prof-frut',
      nome: 'Profª. Isabela',
      email: 'isabela@belojardim.ifpe.edu.br',
      role: 'PROFESSOR',
      uep: 'fruticultura',
    });

    renderLoginPage({ from: { pathname: '/olericultura/professor/mapa' } });
    submitCredentials('isabela@belojardim.ifpe.edu.br');

    expect(await screen.findByTestId('dest-frut-prof-pomar')).toBeInTheDocument();
    expect(screen.queryByTestId('dest-oleri-prof-mapa')).not.toBeInTheDocument();
  });

  it('deve respeitar fromPath quando compatível com papel e UEP de Fruticultura', async () => {
    mockSuccessfulLogin({
      token: 'mock-prof-frut',
      nome: 'Profª. Isabela',
      email: 'isabela@belojardim.ifpe.edu.br',
      role: 'PROFESSOR',
      uep: 'fruticultura',
    });

    renderLoginPage({ from: { pathname: '/fruticultura/professor/configuracoes' } });
    submitCredentials('isabela@belojardim.ifpe.edu.br');

    expect(await screen.findByTestId('dest-frut-prof-config')).toBeInTheDocument();
  });

  it('deve ignorar fromPath de Fruticultura ao logar como PROFESSOR de Olericultura', async () => {
    mockSuccessfulLogin({
      token: 'mock-prof-oleri',
      nome: 'Prof. George',
      email: 'george@belojardim.ifpe.edu.br',
      role: 'PROFESSOR',
      uep: 'olericultura',
    });

    renderLoginPage({ from: { pathname: '/fruticultura/professor/pomar' } });
    submitCredentials('george@belojardim.ifpe.edu.br');

    expect(await screen.findByTestId('dest-oleri-prof-mapa')).toBeInTheDocument();
    expect(screen.queryByTestId('dest-frut-prof-pomar')).not.toBeInTheDocument();
  });

  it('deve bloquear redirecionamento de ALUNO para /fruticultura/aluno/equipamentos ou outra UEP via fromPath', async () => {
    mockSuccessfulLogin({
      token: 'mock-aluno-frut',
      nome: 'Estudante Pomar',
      email: 'aluno@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: 'fruticultura',
    });

    renderLoginPage({ from: { pathname: '/fruticultura/aluno/equipamentos' } });
    submitCredentials('aluno@discente.ifpe.edu.br');

    expect(await screen.findByTestId('dest-frut-aluno-pomar')).toBeInTheDocument();
    expect(screen.queryByTestId('dest-frut-aluno-equip')).not.toBeInTheDocument();
  });

  it('deve bloquear redirecionamento de ALUNO de Olericultura para /olericultura/configuracoes via fromPath', async () => {
    mockSuccessfulLogin({
      token: 'mock-aluno-oleri',
      nome: 'Estudante Horta',
      email: 'aluno@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: 'olericultura',
    });

    renderLoginPage({ from: { pathname: '/olericultura/configuracoes' } });
    submitCredentials('aluno@discente.ifpe.edu.br');

    expect(await screen.findByTestId('dest-oleri-aluno-mapa')).toBeInTheDocument();
  });

  it('não deve confiar em fromPath de Fruticultura quando user.uep não estiver confirmada e deve direcionar ALUNO para onboarding', async () => {
    mockSuccessfulLogin({
      token: 'mock-aluno-sem-uep',
      nome: 'Estudante Sem UEP',
      email: 'novo@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: undefined,
    });

    renderLoginPage({ from: { pathname: '/fruticultura/aluno/pomar' } });
    submitCredentials('novo@discente.ifpe.edu.br');

    expect(await screen.findByTestId('dest-aluno-onboarding')).toBeInTheDocument();
    expect(screen.queryByTestId('dest-frut-aluno-pomar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dest-oleri-aluno-mapa')).not.toBeInTheDocument();
  });
});
