import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { TurmasProfessorPage } from './TurmasProfessorPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import * as UepContextModule from '../../../../contexts/UepContext';
import { turmaService, Turma } from '../../../../services/turmaService';

const turmaInicial: Turma = {
  id: 'turma-agro-2026-1',
  codigo: 'AGRO-459',
  nome: 'Agronomia 2026.1',
  professorId: 'prof-george',
  professorNome: 'Prof. George Henrique',
  uep: 'olericultura',
  anoSemestre: '2026.1',
  quantidadeAlunos: 2,
  criadaEm: '2026-01-15T12:00:00Z',
};

describe('TurmasProfessorPage - turmas persistidas no servidor', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([turmaInicial]);
    vi.spyOn(turmaService, 'criarTurma').mockResolvedValue({
      ...turmaInicial,
      id: 'turma-pratica',
      nome: 'Turma Pratica Vespertino',
    });

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof',
        nome: 'Prof. George Henrique',
        email: 'george@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    vi.spyOn(UepContextModule, 'useUep').mockReturnValue({
      selectedUep: 'olericultura',
      setSelectedUep: vi.fn(),
      clearSelectedUep: vi.fn(),
    });
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <TurmasProfessorPage />
      </MemoryRouter>,
    );

  it('renderiza o título e a lista inicial de turmas', async () => {
    renderComponent();

    expect(screen.getByRole('heading', { name: /minhas turmas/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /abrir menu do sistema/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /voltar/i })).toBeInTheDocument();
    expect(screen.getByText(/como funciona o acesso/i)).toBeInTheDocument();
    expect((await screen.findAllByText('AGRO-459'))[0]).toBeInTheDocument();
  });

  it('mostra o estado vazio quando o servidor não retorna turmas', async () => {
    vi.mocked(turmaService.listarTurmas).mockResolvedValueOnce([]);
    renderComponent();

    expect(await screen.findByText(/nenhuma turma cadastrada/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /nova turma/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /criar turma agora/i })).toBeInTheDocument();
  });

  it('abre o menu lateral', () => {
    renderComponent();
    fireEvent.click(screen.getByRole('button', { name: /abrir menu do sistema/i }));
    expect(screen.getByText(/módulos do terrarium/i)).toBeInTheDocument();
  });

  it('cria uma nova turma pela API e atualiza a lista', async () => {
    renderComponent();
    fireEvent.click(await screen.findByRole('button', { name: /nova turma/i }));

    expect(screen.getByRole('heading', { name: /cadastrar nova turma/i })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/ex: agronomia/i), {
      target: { value: 'Turma Pratica Vespertino' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar e gerar código/i }));

    await waitFor(() => {
      expect(screen.getByText('Turma Pratica Vespertino')).toBeInTheDocument();
    });
    expect(turmaService.criarTurma).toHaveBeenCalledWith(
      expect.objectContaining({ nome: 'Turma Pratica Vespertino' }),
    );
  });

  it('copia o código da turma', async () => {
    renderComponent();
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: writeTextSpy } });

    fireEvent.click((await screen.findAllByRole('button', { name: /copiar/i }))[0]);

    expect(writeTextSpy).toHaveBeenCalledWith('AGRO-459');
    expect(await screen.findByText(/copiado/i)).toBeInTheDocument();
  });

  it('exibe a ação de detalhes com a contagem de alunos', async () => {
    renderComponent();
    const botoes = await screen.findAllByRole('button', { name: /ver detalhes/i });
    expect(botoes.length).toBeGreaterThan(0);
    expect(screen.getByText(/2 alunos/i)).toBeInTheDocument();
  });
});
