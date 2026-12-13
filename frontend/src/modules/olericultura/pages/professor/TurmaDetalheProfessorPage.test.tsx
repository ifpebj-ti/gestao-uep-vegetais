import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TurmaDetalheProfessorPage } from './TurmaDetalheProfessorPage';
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

describe('TurmaDetalheProfessorPage - detalhes autorizados pelo servidor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([turmaInicial]);
  });

  const renderComponent = (turmaId = 'turma-agro-2026-1') =>
    render(
      <MemoryRouter initialEntries={[`/olericultura/professor/turmas/${turmaId}`]}>
        <Routes>
          <Route
            path="/olericultura/professor/turmas/:id"
            element={<TurmaDetalheProfessorPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

  it('renderiza os detalhes da turma e o código de acesso retornados pelo servidor', async () => {
    renderComponent();

    expect(await screen.findByRole('heading', { name: /agronomia 2026.1/i })).toBeInTheDocument();
    expect(screen.getAllByText('AGRO-459')[0]).toBeInTheDocument();
    expect(screen.getByText(/alunos matriculados/i)).toBeInTheDocument();
    expect(screen.getByText(/listagem individual e remo/i)).toBeInTheDocument();
  });

  it('exibe a UEP e a quantidade de alunos autorizada pela API', async () => {
    renderComponent();

    expect(await screen.findByText(/horta \/ olericultura/i)).toBeInTheDocument();
    expect(screen.getAllByText('2')[0]).toBeInTheDocument();
  });

  it('copia o código da turma', async () => {
    renderComponent();
    await screen.findByRole('heading', { name: /agronomia 2026.1/i });

    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: writeTextSpy } });

    fireEvent.click(screen.getByRole('button', { name: /copiar código/i }));

    expect(writeTextSpy).toHaveBeenCalledWith('AGRO-459');
    expect(await screen.findByText(/código copiado/i)).toBeInTheDocument();
  });

  it('informa que a gestão individual de discentes depende de endpoint próprio', async () => {
    renderComponent();
    expect(await screen.findByText(/gestão individual de discentes e exclusão de turmas/i)).toBeInTheDocument();
  });

  it('exibe mensagem amigável quando a turma não existir', async () => {
    vi.mocked(turmaService.listarTurmas).mockResolvedValueOnce([]);
    renderComponent('turma-inexistente-999');

    expect(await screen.findByRole('heading', { name: /turma não encontrada/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /voltar para minhas turmas/i })).toBeInTheDocument();
  });

  it('SEGURANÇA: bloqueia uma turma que não veio na lista autorizada pela API', async () => {
    vi.mocked(turmaService.listarTurmas).mockResolvedValueOnce([]);
    renderComponent('turma-agro-2026-1');

    expect(await screen.findByRole('heading', { name: /turma não encontrada/i })).toBeInTheDocument();
    expect(screen.queryByText(/alunos matriculados/i)).not.toBeInTheDocument();
  });
});
