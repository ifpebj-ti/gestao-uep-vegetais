import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { PomarMenu } from './PomarMenu';
import * as AuthContextModule from '../../../contexts/AuthContext';

describe('PomarMenu', () => {
  const mockAuth = (role: 'PROFESSOR' | 'ALUNO' | 'ADMIN') => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: `token-${role.toLowerCase()}`,
        nome:
          role === 'PROFESSOR'
            ? 'Profª. Isabela França'
            : role === 'ADMIN'
              ? 'Admin IFPE'
              : 'Estudante Fruticultura',
        email:
          role === 'ALUNO'
            ? 'aluno@discente.ifpe.edu.br'
            : 'isabela.franca.lima@belojardim.ifpe.edu.br',
        role,
        uep: role === 'ADMIN' ? undefined : 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      logout: vi.fn(),
    });
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuth('PROFESSOR');
  });

  const renderPomarMenu = (isOpen = true, onClose = vi.fn()) => {
    return render(
      <MemoryRouter initialEntries={['/fruticultura/professor/pomar']}>
        <PomarMenu isOpen={isOpen} onClose={onClose} />
      </MemoryRouter>
    );
  };

  it('não deve renderizar nada quando isOpen for false', () => {
    renderPomarMenu(false);
    expect(screen.queryByText(/Módulos do Pomar/i)).not.toBeInTheDocument();
  });

  it('deve renderizar Mapa, Equipamentos e Configurações para PROFESSOR sem atalhos de ADMIN', () => {
    renderPomarMenu(true);

    expect(screen.getByText(/Módulos do Pomar/i)).toBeInTheDocument();
    expect(screen.getByText(/Mapa do Pomar/i)).toBeInTheDocument();
    expect(screen.getByText(/Materiais & Equipamentos/i)).toBeInTheDocument();
    expect(screen.getByText(/Configurações & Layout 3D/i)).toBeInTheDocument();
    expect(screen.getByText(/Sair da Conta/i)).toBeInTheDocument();

    expect(screen.queryByText(/Painel do Administrador/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Acessar Olericultura/i)).not.toBeInTheDocument();
  });

  it('NÃO deve exibir Materiais & Equipamentos nem Configurações para ALUNO', () => {
    mockAuth('ALUNO');
    renderPomarMenu(true);

    expect(screen.getByText(/Minhas Quadras & Mapa/i)).toBeInTheDocument();
    expect(screen.getByText(/Sair da Conta/i)).toBeInTheDocument();
    expect(screen.queryByText(/Materiais & Equipamentos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Configurações & Layout 3D/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Painel do Administrador/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Acessar Olericultura/i)).not.toBeInTheDocument();
  });

  it('NÃO deve exibir atalhos mortos de ADMIN (Painel do Administrador ou Acessar Olericultura)', () => {
    mockAuth('ADMIN');
    renderPomarMenu(true);

    expect(screen.queryByText(/Painel do Administrador/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Acessar Olericultura/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Materiais & Equipamentos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Configurações & Layout 3D/i)).not.toBeInTheDocument();
  });

  it('deve chamar onClose ao clicar no botão de fechar', () => {
    const handleClose = vi.fn();
    renderPomarMenu(true, handleClose);

    const btnFechar = screen.getByRole('button', { name: /fechar menu/i });
    fireEvent.click(btnFechar);

    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('deve navegar para Mapa, Equipamentos, Configurações e aguardar logout revogado antes de ir para /login', async () => {
    const logoutMock = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof',
        nome: 'Docente Fruticultura',
        email: 'docente@example.test',
        role: 'PROFESSOR',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      logout: logoutMock,
    });

    render(
      <MemoryRouter initialEntries={['/fruticultura/professor/pomar']}>
        <PomarMenu isOpen={true} onClose={onClose} />
        <Routes>
          <Route path="/fruticultura/professor/pomar" element={<div data-testid="rota-pomar" />} />
          <Route path="/fruticultura/professor/equipamentos" element={<div data-testid="rota-equip" />} />
          <Route path="/fruticultura/professor/configuracoes" element={<div data-testid="rota-config" />} />
          <Route path="/login" element={<div data-testid="rota-login" />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /mapa do pomar/i }));
    expect(screen.getByTestId('rota-pomar')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /materiais & equipamentos/i }));
    expect(screen.getByTestId('rota-equip')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /configurações & layout 3d/i }));
    expect(screen.getByTestId('rota-config')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole('button', { name: /sair da conta/i }));
    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('rota-login')).toBeInTheDocument();
    });
  });
});
