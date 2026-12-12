import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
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
      completeMfaLogin: vi.fn(),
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
});