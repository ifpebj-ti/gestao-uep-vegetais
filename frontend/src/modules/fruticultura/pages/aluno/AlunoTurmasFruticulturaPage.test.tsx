import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoTurmasFruticulturaPage } from './AlunoTurmasFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { turmaService } from '../../../../services/turmaService';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';

describe('AlunoTurmasFruticulturaPage', () => {
  const mockAuth = (
    role: 'ALUNO' | 'PROFESSOR' | 'ADMIN' = 'ALUNO',
    uep: 'fruticultura' | 'olericultura' | undefined = 'fruticultura'
  ) => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-fruti',
        nome: 'Discente Fruticultura',
        email: 'aluno.fruti@discente.ifpe.edu.br',
        role,
        uep,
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
    mockAuth('ALUNO', 'fruticultura');
  });

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/turmas']}>
        <AlunoTurmasFruticulturaPage />
      </MemoryRouter>
    );

  it('bloqueia perfis que não sejam ALUNO de Fruticultura', () => {
    mockAuth('ALUNO', 'olericultura');
    renderPage();
    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
  });

  it('exibe turmas de fruticultura e permite entrar em nova turma por código', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([
      {
        id: 't-1',
        codigo: 'FRUT2026',
        nome: 'Fruticultura Tropical',
        professorId: 'p-1',
        professorNome: 'Profª. Isabela',
        uep: 'fruticultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 14,
        criadaEm: '2026-09-01T10:00:00Z',
      },
      {
        id: 't-oleri',
        codigo: 'OLER2026',
        nome: 'Turma Olericultura',
        professorId: 'p-2',
        professorNome: 'Prof George',
        uep: 'olericultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 10,
        criadaEm: '2026-09-01T10:00:00Z',
      },
    ]);
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);
    const entrarSpy = vi.spyOn(turmaService, 'entrarPorCodigoApi').mockResolvedValue({
      id: 't-2',
      codigo: 'POMAR123',
      nome: 'Manejo de Pomares',
      professorId: 'p-1',
      professorNome: 'Profª. Isabela',
      uep: 'fruticultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 15,
      criadaEm: '2026-09-02T10:00:00Z',
    });

    renderPage();

    expect(await screen.findByText('Fruticultura Tropical')).toBeInTheDocument();
    expect(screen.queryByText('Turma Olericultura')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /entrar em turma/i }));
    const input = screen.getByLabelText(/código da turma/i);
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: /confirmar ingresso/i }));
    expect(await screen.findByText(/8 caracteres alfanuméricos/i)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'pomar123' } });
    fireEvent.click(screen.getByRole('button', { name: /confirmar ingresso/i }));
    await waitFor(() => {
      expect(entrarSpy).toHaveBeenCalledWith('POMAR123');
    });
  });

  it('exibe estado vazio quando não há turmas vinculadas', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);

    renderPage();

    expect(
      await screen.findByText(/ainda não está matriculado em nenhuma turma/i)
    ).toBeInTheDocument();
  });

  it('exibe estado de erro e permite tentar novamente', async () => {
    const spy = vi
      .spyOn(turmaService, 'listarTurmasApi')
      .mockRejectedValueOnce(new ApiError('Erro de conexão', 500))
      .mockResolvedValueOnce([]);
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText(/erro de conexão/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
  });
});
