import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import packageJson from '../../../../package.json';
import { TerrariumMenu } from './TerrariumMenu';
import { AuthProvider } from '../../../contexts/AuthContext';
import * as AuthContextModule from '../../../contexts/AuthContext';

describe('TerrariumMenu', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const renderTerrariumMenu = (
    isOpen = true,
    onClose = vi.fn(),
    onFocusLocation = vi.fn()
  ) => {
    return render(
      <MemoryRouter initialEntries={['/mapa']}>
        <AuthProvider>
          <TerrariumMenu
            isOpen={isOpen}
            onClose={onClose}
            onFocusLocation={onFocusLocation}
          />
        </AuthProvider>
      </MemoryRouter>
    );
  };

  it('não deve renderizar nada quando isOpen for false', () => {
    renderTerrariumMenu(false);
    expect(screen.queryByText(/Módulos do Terrarium/i)).not.toBeInTheDocument();
  });

  it('deve renderizar os itens do menu (incluindo Colheita) e saudação de boas-vindas quando isOpen for true', () => {
    renderTerrariumMenu(true);

    expect(screen.getByText(/Módulos do Terrarium/i)).toBeInTheDocument();
    expect(screen.getByText(/Bem - vindo,/i)).toBeInTheDocument();
    expect(screen.getByText(/^Mapa$/i)).toBeInTheDocument();
    expect(screen.getByText(/Gestão de Canteiros/i)).toBeInTheDocument();
    expect(screen.getByText(/^Colheita$/i)).toBeInTheDocument();
    expect(screen.getByText(/Modelos de Culturas/i)).toBeInTheDocument();
    expect(screen.getByText(/Irrigação & Reservatório/i)).toBeInTheDocument();
    expect(screen.getByText(/Compostagem & Minhocário/i)).toBeInTheDocument();
    expect(screen.queryByText(/Turmas & Avaliações/i)).not.toBeInTheDocument();
  });

  it('deve exibir a versão sincronizada no rodapé', () => {
    renderTerrariumMenu(true);

    expect(screen.getByText(`Terrarium v${packageJson.version}`)).toBeInTheDocument();
  });

  it('deve chamar onClose ao clicar no botão de fechar', () => {
    const handleClose = vi.fn();
    renderTerrariumMenu(true, handleClose);

    const btnFechar = screen.getByRole('button', { name: /fechar menu/i });
    fireEvent.click(btnFechar);

    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('deve exibir Irrigação & Reservatório como Em breve e navegar para a tela em desenvolvimento ao clicar', () => {
    const handleClose = vi.fn();
    const handleFocus = vi.fn();
    renderTerrariumMenu(true, handleClose, handleFocus);

    const btnIrrigacao = screen.getByRole('button', {
      name: /irrigação & reservatório/i,
    });
    expect(btnIrrigacao).toHaveTextContent(/em breve/i);
    fireEvent.click(btnIrrigacao);

    expect(handleFocus).not.toHaveBeenCalled();
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('deve exibir apenas Meus Canteiros, Mapa da UEP e Sair da Conta para ALUNO de Olericultura', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Estudante IFPE',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    const handleClose = vi.fn();
    const handleSelectMode = vi.fn();
    render(
      <MemoryRouter initialEntries={['/olericultura/aluno/mapa']}>
        <TerrariumMenu
          isOpen={true}
          onClose={handleClose}
          alunoViewMode="meus_canteiros"
          onSelectAlunoViewMode={handleSelectMode}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Mapa da UEP')).toBeInTheDocument();
    expect(screen.getByText('Minhas Turmas')).toBeInTheDocument();
    expect(screen.getByText('Meus Canteiros')).toBeInTheDocument();
    expect(screen.getByText(/Irrigação & Reservatório/i)).toBeInTheDocument();
    expect(screen.getByText('Em breve')).toBeInTheDocument();
    expect(screen.getByText('Sair da Conta')).toBeInTheDocument();

    expect(screen.queryByText(/Gestão de Canteiros/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Colheita$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Modelos de Culturas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Compostagem & Minhocário/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Configurações & Layout 3D/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Mapa da UEP'));
    expect(handleSelectMode).toHaveBeenCalledWith('mapa_geral');
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('exibe Configurações & Layout 3D para qualquer professor ativo vinculado à Olericultura', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof',
        nome: 'Prof. George',
        email: 'george@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderTerrariumMenu(true);

    expect(screen.getByRole('button', { name: /configurações & layout 3d/i })).toBeInTheDocument();
  });

  it.each([
    {
      caso: 'professor da Fruticultura',
      user: {
        token: 't1',
        nome: 'Prof. Fruticultura',
        email: 'fruti@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'fruticultura',
      },
    },
    {
      caso: 'aluno da Olericultura',
      user: {
        token: 't2',
        nome: 'Aluno',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'olericultura',
      },
    },
    {
      caso: 'administrador',
      user: {
        token: 't3',
        nome: 'Admin',
        email: 'admin@belojardim.ifpe.edu.br',
        role: 'ADMIN',
      },
    },
  ])('oculta Configurações & Layout 3D para $caso', ({ user }) => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user,
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderTerrariumMenu(true);

    expect(
      screen.queryByRole('button', { name: /configurações & layout 3d/i }),
    ).not.toBeInTheDocument();
  });
});
