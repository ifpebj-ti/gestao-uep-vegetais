import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { AuthProvider } from '../../../contexts/AuthContext';
import { UepProvider } from '../../../contexts/UepContext';
import { authService, UserSession } from '../../../services/authService';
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
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/fruticultura/professor/pomar" element={<div data-testid="dest-frut-prof-pomar" />} />
                <Route path="/fruticultura/professor/configuracoes" element={<div data-testid="dest-frut-prof-config" />} />
                <Route path="/fruticultura/aluno/pomar" element={<div data-testid="dest-frut-aluno-pomar" />} />
                <Route path="/fruticultura/aluno/equipamentos" element={<div data-testid="dest-frut-aluno-equip" />} />
                <Route path="/olericultura/professor/mapa" element={<div data-testid="dest-oleri-prof-mapa" />} />
                <Route path="/olericultura/aluno/mapa" element={<div data-testid="dest-oleri-aluno-mapa" />} />
                <Route path="/admin" element={<div data-testid="dest-admin" />} />
              </Routes>
            </GoogleOAuthProvider>
          </UepProvider>
        </AuthProvider>
      </MemoryRouter>
    );
  };

  const mockSuccessfulLogin = (session: UserSession) => {
    vi.spyOn(authService, 'login').mockResolvedValue(session);
    vi.spyOn(authService, 'validarSessaoAtiva').mockResolvedValue(session);
  };

  const submitCredentials = (email: string, senha = 'Password123!') => {
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: email } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: senha } });
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
  };

  it('deve renderizar os campos de e-mail e senha e o botão de entrar', () => {
    renderLoginPage();

    expect(screen.getByLabelText('E-mail')).toBeInTheDocument();
    expect(screen.getByLabelText('Senha')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^entrar$/i })).toBeInTheDocument();
  });

  it('deve exibir mensagem de erro se tentar enviar formulário vazio', async () => {
    renderLoginPage();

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

  it('não deve confiar em fromPath de Fruticultura quando user.uep não estiver confirmada', async () => {
    mockSuccessfulLogin({
      token: 'mock-aluno-sem-uep',
      nome: 'Estudante Sem UEP',
      email: 'novo@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: undefined,
    });

    renderLoginPage({ from: { pathname: '/fruticultura/aluno/pomar' } });
    submitCredentials('novo@discente.ifpe.edu.br');

    expect(await screen.findByTestId('dest-oleri-aluno-mapa')).toBeInTheDocument();
    expect(screen.queryByTestId('dest-frut-aluno-pomar')).not.toBeInTheDocument();
  });
});
