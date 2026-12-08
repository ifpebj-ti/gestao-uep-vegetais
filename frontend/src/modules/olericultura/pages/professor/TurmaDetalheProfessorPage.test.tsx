import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TurmaDetalheProfessorPage } from './TurmaDetalheProfessorPage';
import { turmaService, Turma } from '../../../../services/turmaService';

const turmaApi: Turma = {
  id: 'turma-uuid-01',
  codigo: 'AB12CD34',
  nome: 'Agronomia 2026.2 - Olericultura',
  professorId: 'prof-uuid-01',
  professorNome: 'Docente Olericultura',
  uep: 'olericultura',
  anoSemestre: '2026.2',
  quantidadeAlunos: 5,
  criadaEm: '2026-12-08T10:00:00Z',
};

describe('TurmaDetalheProfessorPage - Detalhes da Turma via API', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([turmaApi]);
  });

  const renderComponent = (turmaId = 'turma-uuid-01') =>
    render(
      <MemoryRouter initialEntries={[`/olericultura/professor/turmas/${turmaId}`]}>
        <Routes>
          <Route
            path="/olericultura/professor/turmas/:id"
            element={<TurmaDetalheProfessorPage />}
          />
        </Routes>
      </MemoryRouter>
    );

  it('deve renderizar os detalhes da turma vindos do servidor e aviso para sub-recursos sem endpoint', async () => {
    renderComponent();

    expect(await screen.findByRole('heading', { name: /agronomia 2026\.2/i })).toBeInTheDocument();
    expect(screen.getAllByText('AB12CD34').length).toBeGreaterThan(0);
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText(/listagem individual e remoção de alunos ainda indisponíveis/i)).toBeInTheDocument();
  });

  it('deve copiar o código da turma ao clicar em Copiar Código', async () => {
    renderComponent();
    await screen.findByRole('heading', { name: /agronomia 2026\.2/i });

    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextSpy,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /copiar código/i }));

    expect(writeTextSpy).toHaveBeenCalledWith('AB12CD34');
    expect(await screen.findByText(/código copiado/i)).toBeInTheDocument();
  });

  it('deve exibir turma não encontrada quando o servidor não retornar a turma solicitada (isolamento server-side)', async () => {
    renderComponent('turma-de-outro-professor');

    expect(await screen.findByRole('heading', { name: /turma não encontrada/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /voltar para minhas turmas/i })).toBeInTheDocument();
  });
});
