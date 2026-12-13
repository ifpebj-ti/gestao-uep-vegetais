import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoIrrigacaoFruticulturaPage } from './AlunoIrrigacaoFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';

describe('AlunoIrrigacaoFruticulturaPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza tela de irrigação em desenvolvimento para ALUNO de Fruticultura', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Discente Fruticultura',
        email: 'aluno.fruti@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/irrigacao']}>
        <AlunoIrrigacaoFruticulturaPage />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: /irrigação em desenvolvimento/i })
    ).toBeInTheDocument();
  });

  it('bloqueia acesso de aluno de Olericultura', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-oleri',
        nome: 'Aluno Olericultura',
        email: 'oleri@discente.ifpe.edu.br',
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

    render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/irrigacao']}>
        <AlunoIrrigacaoFruticulturaPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
  });
});
