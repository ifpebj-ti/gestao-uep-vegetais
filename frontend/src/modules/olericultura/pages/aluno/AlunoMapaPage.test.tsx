import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoMapaPage } from './AlunoMapaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';

vi.mock('../../components/TerrariumMap', () => ({
  TerrariumMap: () => <div data-testid="terrarium-map-mock">Mapa 3D Mock</div>,
}));

describe('AlunoMapaPage - Dashboard do Estudante', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Estudante IFPE',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      logout: vi.fn(),
    });
  });

  const renderComponent = (initialEntry = '/olericultura/aluno/mapa') =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <AlunoMapaPage />
      </MemoryRouter>
    );

  it('deve iniciar no Mapa 3D da UEP com controles de câmera e permitir abrir Meus Canteiros pelo menu', () => {
    renderComponent();

    expect(screen.getByText('Área do Aluno')).toBeInTheDocument();
    expect(screen.getByTestId('terrarium-map-mock')).toBeInTheDocument();
    expect(screen.getByText(/planta baixa \(2d\)/i)).toBeInTheDocument();
    expect(screen.getByText(/3d isométrica/i)).toBeInTheDocument();
    expect(screen.getByText(/nível do solo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /abrir menu de navegação do sistema/i }));
    fireEvent.click(screen.getByRole('button', { name: /meus canteiros/i }));

    expect(screen.getByText(/painel do estudante/i)).toBeInTheDocument();
    expect(screen.getByText(/meus canteiros designados/i)).toBeInTheDocument();
    expect(screen.getByText(/minhas atividades/i)).toBeInTheDocument();
  });

  it('deve permitir alternar de volta para o Mapa 3D pelo menu lateral', () => {
    renderComponent('/olericultura/aluno/mapa?view=canteiros');

    expect(screen.getByText(/meus canteiros designados/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /abrir menu de navegação do sistema/i }));
    fireEvent.click(screen.getByRole('button', { name: /mapa da uep/i }));

    expect(screen.getByTestId('terrarium-map-mock')).toBeInTheDocument();
  });

  it('deve abrir modal de código de turma ao clicar em Trocar e permitir validar novo código', async () => {
    renderComponent('/olericultura/aluno/mapa?view=canteiros');

    const btnTrocar = screen.getByRole('button', { name: /trocar/i });
    fireEvent.click(btnTrocar);

    expect(screen.getByRole('heading', { name: /digite o código da turma/i })).toBeInTheDocument();

    const inputCodigo = screen.getByLabelText(/código da turma/i);
    fireEvent.change(inputCodigo, { target: { value: 'AGRO-459' } });

    const btnEntrar = screen.getByRole('button', { name: /entrar na turma/i });
    fireEvent.click(btnEntrar);

    await waitFor(() => {
      expect(screen.getByText(/turma .* vinculada com sucesso/i)).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /digite o código da turma/i })).not.toBeInTheDocument();
    }, { timeout: 2000 });
  });

  it('deve permitir ao aluno marcar/desmarcar tarefas práticas na lista', () => {
    renderComponent('/olericultura/aluno/mapa?view=canteiros');

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBeGreaterThan(0);

    const primeira = checkboxes[0];
    const initialChecked = (primeira as HTMLInputElement).checked;

    fireEvent.click(primeira);
    expect((primeira as HTMLInputElement).checked).toBe(!initialChecked);
  });
});

