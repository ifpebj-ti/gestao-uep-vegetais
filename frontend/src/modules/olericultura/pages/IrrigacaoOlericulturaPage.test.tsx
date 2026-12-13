import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { IrrigacaoOlericulturaPage } from './IrrigacaoOlericulturaPage';
import * as AuthContextModule from '../../../contexts/AuthContext';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('IrrigacaoOlericulturaPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-oleri',
        nome: 'Docente Olericultura',
        email: 'docente@exemplo.edu',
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
  });

  it('deve exibir a tela de irrigação em desenvolvimento sem formulários nem ações de cadastro', () => {
    render(
      <MemoryRouter>
        <IrrigacaoOlericulturaPage />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: /irrigação em desenvolvimento/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Esta funcionalidade está sendo preparada e estará disponível em uma versão futura do Terrarium\. Estamos trabalhando para oferecer uma experiência completa de gerenciamento e monitoramento da irrigação\./i
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /registrar irrigação/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /voltar à página anterior/i }));
    expect(mockNavigate).toHaveBeenCalled();
  });
});
