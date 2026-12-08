import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PainelTurmasProfessor } from './PainelTurmasProfessor';
import { turmaService, Turma } from '../../../services/turmaService';
import { ApiError } from '../../../services/apiClient';

const turmaExistente: Turma = {
  id: 'turma-uuid-10',
  codigo: 'AB12CD34',
  nome: 'Olericultura Geral 2026.2',
  professorId: 'prof-uuid-1',
  professorNome: 'Docente Olericultura',
  uep: 'olericultura',
  anoSemestre: '2026.2',
  quantidadeAlunos: 7,
  criadaEm: '2026-12-08T10:00:00Z',
};

describe('PainelTurmasProfessor - Drawer de Turmas do Professor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('deve exibir carregamento e listar as turmas retornadas pelo servidor', async () => {
    let resolverLista!: (turmas: Turma[]) => void;
    vi.spyOn(turmaService, 'listarTurmas').mockReturnValue(
      new Promise((resolve) => {
        resolverLista = resolve;
      })
    );

    render(<PainelTurmasProfessor isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent(/carregando turmas/i);

    resolverLista([turmaExistente]);

    expect(await screen.findByText('Olericultura Geral 2026.2')).toBeInTheDocument();
    expect(screen.getByText('AB12CD34')).toBeInTheDocument();
    expect(screen.getByText(/7 aluno\(s\)/i)).toBeInTheDocument();
  });

  it('deve exibir estado vazio quando GET /api/turmas retornar lista vazia sem erro', async () => {
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([]);

    render(<PainelTurmasProfessor isOpen={true} onClose={vi.fn()} />);

    expect(
      await screen.findByText(/você ainda não tem turmas cadastradas/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('M-03: deve exibir erro de GET /api/turmas diretamente no drawer sem abrir modalNovaTurma e permitir recarregar', async () => {
    const listarSpy = vi
      .spyOn(turmaService, 'listarTurmas')
      .mockRejectedValueOnce(new ApiError('Falha ao consultar turmas no servidor', 500))
      .mockResolvedValueOnce([turmaExistente]);

    render(<PainelTurmasProfessor isOpen={true} onClose={vi.fn()} />);

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/falha ao consultar turmas no servidor/i);
    expect(
      screen.queryByRole('heading', { name: /^criar nova turma$/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/você ainda não tem turmas cadastradas/i)
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Olericultura Geral 2026.2')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('M-03: deve manter erro de criação isolado no submodal sem apagar a lista e incluir nova turma ao recuperar', async () => {
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([turmaExistente]);
    const criarSpy = vi
      .spyOn(turmaService, 'criarTurma')
      .mockRejectedValueOnce(new Error('Erro temporário ao salvar turma'))
      .mockResolvedValueOnce({
        ...turmaExistente,
        id: 'turma-uuid-11',
        codigo: 'ZX98CV76',
        nome: 'Turma Hortaliças Folhosas',
        quantidadeAlunos: 0,
      });

    render(<PainelTurmasProfessor isOpen={true} onClose={vi.fn()} />);
    await screen.findByText('Olericultura Geral 2026.2');

    fireEvent.click(screen.getByRole('button', { name: /criar nova turma/i }));
    expect(screen.getByRole('heading', { name: /^criar nova turma$/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/nome da turma \/ disciplina/i), {
      target: { value: 'Turma Hortaliças Folhosas' },
    });
    fireEvent.change(screen.getByLabelText(/ano \/ semestre/i), {
      target: { value: '2026.2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar e gerar código/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/erro temporário ao salvar turma/i);
    expect(screen.getByText('Olericultura Geral 2026.2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /salvar e gerar código/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Turma Hortaliças Folhosas')).toBeInTheDocument();
    expect(screen.getByText('ZX98CV76')).toBeInTheDocument();
  });
});
