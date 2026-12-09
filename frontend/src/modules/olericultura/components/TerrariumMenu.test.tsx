import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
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

  it('deve chamar onFocusLocation ao clicar em Irrigação & Reservatório', () => {
    const handleClose = vi.fn();
    const handleFocus = vi.fn();
    renderTerrariumMenu(true, handleClose, handleFocus);

    const btnIrrigacao = screen.getByRole('button', {
      name: /irrigação & reservatório/i,
    });
    fireEvent.click(btnIrrigacao);

    expect(handleFocus).toHaveBeenCalledWith('agua');
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('deve exibir opções por papel autoritativo e aguardar logout assíncrono antes de navegar para /login', async () => {
    const logoutMock = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-admin',
        nome: 'Admin Sistema',
        email: 'admin@example.test',
        role: 'ADMIN',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      logout: logoutMock,
    });

    render(
      <MemoryRouter initialEntries={['/gestao-canteiros']}>
        <TerrariumMenu isOpen={true} onClose={onClose} />
        <Routes>
          <Route path="/gestao-canteiros" element={<div data-testid="rota-gestao" />} />
          <Route path="/admin" element={<div data-testid="rota-admin" />} />
          <Route path="/olericultura/professor/turmas" element={<div data-testid="rota-turmas" />} />
          <Route path="/mapa" element={<div data-testid="rota-mapa" />} />
          <Route path="/login" element={<div data-testid="rota-login" />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /painel do administrador/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /minhas turmas & códigos/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /painel do administrador/i }));
    expect(screen.getByTestId('rota-admin')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /compostagem & minhocário/i }));
    expect(screen.getByTestId('rota-mapa')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /sair da conta/i }));
    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('rota-login')).toBeInTheDocument();
    });
  });
});
