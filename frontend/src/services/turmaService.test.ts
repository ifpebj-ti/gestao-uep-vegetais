import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  turmaService,
  isCodigoTurmaValido,
  normalizarCodigoTurma,
  Turma,
} from './turmaService';
import { apiClient } from './apiClient';

const turmaApiFixture: Turma = {
  id: '9e9a7b62-4e77-4f42-b1c2-0f18a0c21a01',
  codigo: 'AB12CD34',
  nome: 'Olericultura Prática 2026.2',
  professorId: '2c12f300-8b0c-4a0d-b0a1-111111111111',
  professorNome: 'Docente Olericultura',
  uep: 'olericultura',
  anoSemestre: '2026.2',
  quantidadeAlunos: 4,
  criadaEm: '2026-12-08T10:00:00Z',
};

describe('turmaService - Integração com /api/turmas e Ausência de Seeds', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('deve listar turmas exclusivamente a partir de GET /api/turmas', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue([turmaApiFixture]);

    const turmas = await turmaService.listarTurmas();

    expect(getSpy).toHaveBeenCalledWith('/turmas');
    expect(turmas).toEqual([turmaApiFixture]);
  });

  it('deve criar nova turma via POST /api/turmas enviando apenas nome e anoSemestre', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(turmaApiFixture);

    const criada = await turmaService.criarTurma({
      nome: '  Olericultura Prática 2026.2  ',
      anoSemestre: ' 2026.2 ',
    });

    expect(postSpy).toHaveBeenCalledWith('/turmas', {
      nome: 'Olericultura Prática 2026.2',
      anoSemestre: '2026.2',
    });
    expect(criada.codigo).toBe('AB12CD34');
  });

  it('deve rejeitar criação de turma com nome ou ano/semestre vazios sem chamar a API', async () => {
    const postSpy = vi.spyOn(apiClient, 'post');

    await expect(turmaService.criarTurma({ nome: '   ', anoSemestre: '2026.2' })).rejects.toThrow(
      /nome da turma/i
    );
    await expect(turmaService.criarTurma({ nome: 'Turma A', anoSemestre: '' })).rejects.toThrow(
      /ano\/semestre/i
    );
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('deve ingressar na turma via POST /api/turmas/entrar com código normalizado de 8 caracteres', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(turmaApiFixture);

    const turma = await turmaService.entrarPorCodigo(' ab12cd34 ');

    expect(postSpy).toHaveBeenCalledWith('/turmas/entrar', { codigo: 'AB12CD34' });
    expect(turma.id).toBe(turmaApiFixture.id);
  });

  it('deve validar formato do código de turma e rejeitar códigos inválidos ou legados (ex: AGRO-459)', async () => {
    const postSpy = vi.spyOn(apiClient, 'post');

    expect(normalizarCodigoTurma(' zx98cv76 ')).toBe('ZX98CV76');
    expect(isCodigoTurmaValido('ZX98CV76')).toBe(true);
    expect(isCodigoTurmaValido('AGRO-459')).toBe(false);
    expect(isCodigoTurmaValido('CURTO')).toBe(false);

    await expect(turmaService.entrarPorCodigo('CODIGO-INEXISTENTE')).rejects.toThrow(
      /8 letras ou números/i
    );
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('SEGURANÇA: não deve criar seeds operacionais nem registros fictícios com storage vazio', () => {
    expect(turmaService.listarTarefas()).toEqual([]);
    expect(turmaService.listarHistorico('c-01')).toEqual([]);
    expect(localStorage.getItem('terrarium_turmas')).toBeNull();
    expect(localStorage.getItem('terrarium_aluno_turma_vinculo')).toBeNull();
  });

  it('deve gerenciar tarefas criadas explicitamente pelo usuário sem seeds', () => {
    const tarefa = turmaService.criarTarefa({
      canteiroId: 'c-01',
      turmaId: turmaApiFixture.id,
      alunoEmail: 'estudante@example.test',
      alunoNome: 'Estudante Teste',
      titulo: 'Capina seletiva entre linhas',
      tipo: 'tratos',
    });

    expect(tarefa.concluida).toBe(false);
    expect(tarefa.vistoProfessor).toBe(false);

    const concluida = turmaService.alternarStatusTarefa(tarefa.id, true, 'Estudante Teste');
    expect(concluida.concluida).toBe(true);
    expect(concluida.concluidaEm).toBeDefined();

    const comVisto = turmaService.darVistoProfessor(tarefa.id, 'Docente Responsável');
    expect(comVisto.vistoProfessor).toBe(true);
    expect(comVisto.vistoPor).toBe('Docente Responsável');

    const historico = turmaService.listarHistorico('c-01');
    expect(historico.some((h) => h.acao === 'Tarefa Concluída')).toBe(true);
  });
});
