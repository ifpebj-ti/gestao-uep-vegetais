import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  turmaService,
  isCodigoTurmaValido,
  normalizarCodigoTurma,
  obterAnoSemestreAtual,
  Turma,
} from './turmaService';
import { apiClient, ApiError } from './apiClient';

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

  afterEach(() => {
    vi.useRealTimers();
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

  it('SEGURANÇA: não deve usar localStorage para turmas nem tarefas', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce([]);
    expect(await turmaService.listarTarefas()).toEqual([]);
    expect(localStorage.getItem('terrarium_turmas')).toBeNull();
    expect(localStorage.getItem('terrarium_aluno_turma_vinculo')).toBeNull();
    expect(localStorage.getItem('terrarium_tarefas_alunos')).toBeNull();
  });

  it('deve gerenciar tarefas via API REST (/api/tarefas)', async () => {
    const tarefaApi = {
      id: 'tar-uuid-1',
      canteiroId: 'c-01',
      turmaId: turmaApiFixture.id,
      alunoEmail: 'estudante@example.test',
      alunoNome: 'Estudante Teste',
      titulo: 'Capina seletiva entre linhas',
      descricao: null,
      tipo: 'tratos' as const,
      dataLimite: null,
      concluida: false,
      concluidaEm: null,
      vistoProfessor: false,
      vistoPor: null,
      criadaEm: '2026-12-14T18:00:00Z',
    };

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce(tarefaApi);
    const tarefa = await turmaService.criarTarefa({
      canteiroId: 'c-01',
      titulo: 'Capina seletiva entre linhas',
      tipo: 'tratos',
    });
    expect(postSpy).toHaveBeenCalledWith('/tarefas', {
      canteiroId: 'c-01',
      titulo: 'Capina seletiva entre linhas',
      descricao: null,
      tipo: 'tratos',
      dataLimite: null,
    });
    expect(tarefa.concluida).toBe(false);

    const putSpy = vi.spyOn(apiClient, 'put')
      .mockResolvedValueOnce({ ...tarefaApi, concluida: true, concluidaEm: '2026-12-14T19:00:00Z' })
      .mockResolvedValueOnce({ ...tarefaApi, concluida: true, vistoProfessor: true, vistoPor: 'Docente Responsável' });

    const concluida = await turmaService.alternarStatusTarefa(tarefa.id, true);
    expect(putSpy).toHaveBeenCalledWith('/tarefas/tar-uuid-1/status', { concluida: true });
    expect(concluida.concluida).toBe(true);

    const comVisto = await turmaService.darVistoProfessor(tarefa.id);
    expect(putSpy).toHaveBeenCalledWith('/tarefas/tar-uuid-1/visto', {});
    expect(comVisto.vistoProfessor).toBe(true);
    expect(comVisto.vistoPor).toBe('Docente Responsável');

    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValueOnce(undefined);
    await turmaService.removerTarefa(tarefa.id);
    expect(deleteSpy).toHaveBeenCalledWith('/tarefas/tar-uuid-1');
  });

  it('deve calcular ano/semestre corretamente para o 1º e 2º semestres', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-15T12:00:00Z'));
    expect(obterAnoSemestreAtual()).toBe('2026.1');

    vi.setSystemTime(new Date('2026-09-20T12:00:00Z'));
    expect(obterAnoSemestreAtual()).toBe('2026.2');
  });

  it('deve retornar [] quando GET /api/turmas ou /api/tarefas responder payload inesperado e propagar falhas', async () => {
    vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce(null as unknown as Turma[])
      .mockRejectedValueOnce(new ApiError('Erro interno', 500))
      .mockResolvedValueOnce(null as unknown as never[]);

    expect(await turmaService.listarTurmas()).toEqual([]);
    await expect(turmaService.listarTurmas()).rejects.toThrow('Erro interno');
    expect(await turmaService.listarTarefas('c-01')).toEqual([]);

    vi.spyOn(apiClient, 'post').mockRejectedValueOnce(new ApiError('Turma não encontrada', 404));
    await expect(turmaService.entrarPorCodigo('AB12CD34')).rejects.toThrow('Turma não encontrada');

    await expect(
      turmaService.criarTarefa({ canteiroId: 'c-01', titulo: '   ', tipo: 'tratos' })
    ).rejects.toThrow(/título da tarefa/i);
  });
});
