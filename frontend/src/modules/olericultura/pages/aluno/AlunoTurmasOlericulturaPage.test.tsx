import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoTurmasOlericulturaPage } from './AlunoTurmasOlericulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { turmaService } from '../../../../services/turmaService';

describe('AlunoTurmasOlericulturaPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-oleri',
        nome: 'Estudante Olericultura',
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
  });

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/olericultura/aluno/turmas']}>
        <AlunoTurmasOlericulturaPage />
      </MemoryRouter>
    );

  it('lista turmas de olericultura e permite matricular em outra turma por código', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([
      {
        id: 't-oleri-1',
        codigo: 'OLER2026',
        nome: 'Olericultura Geral 2026.2',
        professorId: 'p-1',
        professorNome: 'Prof. George',
        uep: 'olericultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 12,
        criadaEm: '2026-09-01T10:00:00Z',
      },
      {
        id: 't-fruti-1',
        codigo: 'FRUT2026',
        nome: 'Fruticultura Ignorada',
        professorId: 'p-2',
        professorNome: 'Profª. Isabela',
        uep: 'fruticultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 8,
        criadaEm: '2026-09-01T10:00:00Z',
      },
    ]);
    const entrarSpy = vi.spyOn(turmaService, 'entrarPorCodigoApi').mockResolvedValue({
      id: 't-oleri-2',
      codigo: 'HORT2026',
      nome: 'Hortaliças II',
      professorId: 'p-1',
      professorNome: 'Prof. George',
      uep: 'olericultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 13,
      criadaEm: '2026-09-02T10:00:00Z',
    });

    renderPage();

    expect(await screen.findByText('Olericultura Geral 2026.2')).toBeInTheDocument();
    expect(screen.queryByText('Fruticultura Ignorada')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /entrar em turma/i }));
    fireEvent.change(screen.getByLabelText(/código da turma/i), {
      target: { value: 'hort2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar ingresso/i }));

    await waitFor(() => {
      expect(entrarSpy).toHaveBeenCalledWith('HORT2026');
    });
  });

  it('bloqueia acesso de aluno de fruticultura', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-fruti',
        nome: 'Aluno Fruti',
        email: 'fruti@discente.ifpe.edu.br',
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

    renderPage();
    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
  });
});
