import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { TurmasProfessorPage } from './TurmasProfessorPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { turmaService, Turma } from '../../../../services/turmaService';

const turmaExistente: Turma = {
  id: 'turma-uuid-01',
  codigo: 'AB12CD34',
  nome: 'Agronomia 2026.2 - Olericultura',
  professorId: 'prof-uuid-01',
  professorNome: 'Docente Olericultura',
  uep: 'olericultura',
  anoSemestre: '2026.2',
  quantidadeAlunos: 3,
  criadaEm: '2026-12-08T10:00:00Z',
};

describe('TurmasProfessorPage - Gestão de Turmas via API /api/turmas', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof',
        nome: 'Docente Olericultura',
        email: 'docente@example.test',
        role: 'PROFESSOR',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      logout: vi.fn(),
    });

    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([turmaExistente]);
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <TurmasProfessorPage />
      </MemoryRouter>
    );

  it('deve carregar e renderizar turmas do servidor sem seeds locais', async () => {
    renderComponent();

    expect(screen.getByRole('heading', { name: /minhas turmas & códigos de acesso/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /abrir menu do sistema/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /voltar/i })).toBeInTheDocument();
    expect(await screen.findByText('AB12CD34')).toBeInTheDocument();
    expect(screen.getByText('Agronomia 2026.2 - Olericultura')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ver detalhes \(3 alunos\)/i })).toBeInTheDocument();
  });

  it('não deve exibir botão duplicado Nova Turma quando não houver turmas cadastradas', async () => {
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([]);

    renderComponent();

    expect(await screen.findByText(/nenhuma turma cadastrada no momento/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^nova turma$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /criar turma agora/i })).toBeInTheDocument();
  });

  it('deve abrir o menu lateral ao clicar no botão de menu', async () => {
    renderComponent();
    await screen.findByText('AB12CD34');

    fireEvent.click(screen.getByRole('button', { name: /abrir menu do sistema/i }));

    expect(screen.getByText(/módulos do terrarium/i)).toBeInTheDocument();
  });

  it('deve criar uma nova turma via POST /api/turmas sem depender de UepContext local', async () => {
    sessionStorage.setItem('terrarium_selected_uep', 'fruticultura');

    const criarSpy = vi.spyOn(turmaService, 'criarTurma').mockResolvedValue({
      id: 'turma-uuid-02',
      codigo: 'ZX98CV76',
      nome: 'Turma Prática Vespertino',
      professorId: 'prof-uuid-01',
      professorNome: 'Docente Olericultura',
      uep: 'olericultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 0,
      criadaEm: '2026-12-08T12:00:00Z',
    });

    renderComponent();
    await screen.findByText('AB12CD34');

    fireEvent.click(screen.getByRole('button', { name: /nova turma/i }));
    expect(screen.getByRole('heading', { name: /cadastrar nova turma/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/nome da turma/i), {
      target: { value: 'Turma Prática Vespertino' },
    });
    fireEvent.change(screen.getByLabelText(/ano \/ semestre/i), {
      target: { value: '2026.2' },
    });

    fireEvent.click(screen.getByRole('button', { name: /salvar e gerar código/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledWith({
        nome: 'Turma Prática Vespertino',
        anoSemestre: '2026.2',
      });
    });

    expect(await screen.findByText('Turma Prática Vespertino')).toBeInTheDocument();
    expect(screen.getByText('ZX98CV76')).toBeInTheDocument();
  });

  it('deve copiar o código oficial da turma para o clipboard ao clicar em Copiar', async () => {
    renderComponent();
    await screen.findByText('AB12CD34');

    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextSpy,
      },
    });

    fireEvent.click(screen.getAllByRole('button', { name: /copiar/i })[0]);

    expect(writeTextSpy).toHaveBeenCalledWith('AB12CD34');
    expect(await screen.findByText('Copiado!')).toBeInTheDocument();
  });
});
