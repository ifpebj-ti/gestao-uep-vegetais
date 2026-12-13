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

  it('deve renderizar Mapa, Minhas Turmas, Equipamentos e Configurações para PROFESSOR sem atalhos de ADMIN', () => {
    renderPomarMenu(true);

    expect(screen.getByText(/Módulos do Pomar/i)).toBeInTheDocument();
    expect(screen.getByText(/Mapa do Pomar/i)).toBeInTheDocument();
    expect(screen.getByText(/Minhas Turmas/i)).toBeInTheDocument();
    expect(screen.getByText(/Gestão de Áreas/i)).toBeInTheDocument();
    expect(screen.getByText(/Colheita/i)).toBeInTheDocument();
    expect(screen.getByText(/Modelos de Culturas/i)).toBeInTheDocument();
    expect(screen.getByText(/Irrigação & Reservatório/i)).toBeInTheDocument();
    expect(screen.getByText(/Materiais & Equipamentos/i)).toBeInTheDocument();
    expect(screen.getByText(/Configurações & Layout 3D/i)).toBeInTheDocument();
    expect(screen.getByText(/Sair da Conta/i)).toBeInTheDocument();

    expect(screen.queryByText(/Painel do Administrador/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Acessar Olericultura/i)).not.toBeInTheDocument();
  });

  it('deve exibir módulos do Aluno de Fruticultura e bloquear Materiais & Equipamentos e Configurações', () => {
    mockAuth('ALUNO');
    const handleClose = vi.fn();
    renderPomarMenu(true, handleClose);

    expect(screen.getByText(/Minhas Quadras & Mapa/i)).toBeInTheDocument();
    expect(screen.getByText(/Minhas Turmas/i)).toBeInTheDocument();
    expect(screen.getByText(/Minhas Áreas/i)).toBeInTheDocument();
    expect(screen.getByText(/Colheita/i)).toBeInTheDocument();
    expect(screen.getByText(/Modelos de Culturas/i)).toBeInTheDocument();
    expect(screen.getByText(/Irrigação & Reservatório/i)).toBeInTheDocument();
    expect(screen.getByText(/Sair da Conta/i)).toBeInTheDocument();

    expect(screen.queryByText(/Gestão de Áreas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Materiais & Equipamentos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Configurações & Layout 3D/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Painel do Administrador/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Acessar Olericultura/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText(/Minhas Turmas/i));
    fireEvent.click(screen.getByText(/Minhas Áreas/i));
    fireEvent.click(screen.getByText(/Colheita/i));
    fireEvent.click(screen.getByText(/Modelos de Culturas/i));
    fireEvent.click(screen.getByText(/Irrigação & Reservatório/i));
    expect(handleClose).toHaveBeenCalledTimes(5);
  });

  it('NÃO deve exibir atalhos mortos de ADMIN ou módulos exclusivos de PROFESSOR para ADMIN', () => {
    mockAuth('ADMIN');
    renderPomarMenu(true);

    expect(screen.queryByText(/Painel do Administrador/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Acessar Olericultura/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Minhas Turmas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gestão de Áreas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Colheita/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Modelos de Culturas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Irrigação & Reservatório/i)).not.toBeInTheDocument();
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
  it('deve fechar o menu ao clicar em Minhas Turmas e ignorar domínio de e-mail para identificar PROFESSOR', () => {
    const handleClose = vi.fn();
    const { unmount } = renderPomarMenu(true, handleClose);

    fireEvent.click(screen.getByText(/Minhas Turmas/i));
    fireEvent.click(screen.getByText(/Gestão de Áreas/i));
    fireEvent.click(screen.getByText(/Colheita/i));
    fireEvent.click(screen.getByText(/Modelos de Culturas/i));
    fireEvent.click(screen.getByText(/Irrigação & Reservatório/i));
    fireEvent.click(screen.getByText(/Materiais & Equipamentos/i));
    fireEvent.click(screen.getByText(/Configurações & Layout 3D/i));
    fireEvent.click(screen.getByText(/Mapa do Pomar/i));
    fireEvent.click(screen.getByText(/Sair da Conta/i));
    expect(handleClose).toHaveBeenCalledTimes(8);
    unmount();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-usuario',
        nome: 'Usuário Sem Papel Docente',
        email: 'docente@belojardim.ifpe.edu.br',
        role: 'USUARIO',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderPomarMenu(true);
    expect(screen.queryByText(/Minhas Turmas/i)).not.toBeInTheDocument();
  });
});
