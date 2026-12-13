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

  it('deve calcular ano/semestre corretamente para o 1º e 2º semestres', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-15T12:00:00Z'));
    expect(obterAnoSemestreAtual()).toBe('2026.1');

    vi.setSystemTime(new Date('2026-09-20T12:00:00Z'));
    expect(obterAnoSemestreAtual()).toBe('2026.2');
  });

  it('deve retornar [] quando GET /api/turmas responder payload inesperado e propagar falhas da API', async () => {
    vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce(null as unknown as Turma[])
      .mockRejectedValueOnce(new ApiError('Erro interno', 500));

    expect(await turmaService.listarTurmas()).toEqual([]);
    await expect(turmaService.listarTurmas()).rejects.toThrow('Erro interno');

    vi.spyOn(apiClient, 'post').mockRejectedValueOnce(new ApiError('Turma não encontrada', 404));
    await expect(turmaService.entrarPorCodigo('AB12CD34')).rejects.toThrow('Turma não encontrada');
  });

  it('deve filtrar tarefas/histórico por canteiro e aluno, remover tarefas e tratar erros/JSON corrompido', () => {
    localStorage.setItem('terrarium_tarefas_alunos', '{json-invalido');
    localStorage.setItem('terrarium_historico_alunos', '{"naoArray":true}');
    expect(turmaService.listarTarefas()).toEqual([]);
    expect(turmaService.listarHistorico('c-01')).toEqual([]);
    localStorage.clear();

    const tarA = turmaService.criarTarefa({
      canteiroId: 'c-01',
      turmaId: turmaApiFixture.id,
      alunoEmail: 'a@example.test',
      alunoNome: 'Aluno A',
      titulo: 'Irrigar C01',
      tipo: 'irrigacao',
    });
    const tarB = turmaService.criarTarefa({
      canteiroId: 'c-02',
      turmaId: turmaApiFixture.id,
      alunoEmail: 'b@example.test',
      alunoNome: 'Aluno B',
      titulo: 'Adubar C02',
      tipo: 'adubacao',
    });

    expect(turmaService.listarTarefas('c-01', 'A@EXAMPLE.TEST')).toHaveLength(1);
    expect(turmaService.listarTarefas(undefined, 'b@example.test')).toHaveLength(1);

    // Reabrir tarefa após conclusão
    turmaService.alternarStatusTarefa(tarA.id, true, 'Aluno A');
    const reaberta = turmaService.alternarStatusTarefa(tarA.id, false, 'Aluno A');
    expect(reaberta.concluida).toBe(false);
    expect(reaberta.concluidaEm).toBeUndefined();

    // Remover tarefa
    turmaService.removerTarefa(tarB.id);
    expect(turmaService.listarTarefas('c-02')).toEqual([]);

    // Erros para ID inexistente
    expect(() => turmaService.alternarStatusTarefa('inexistente', true, 'X')).toThrow(
      /tarefa não encontrada/i
    );
    expect(() => turmaService.darVistoProfessor('inexistente', 'Docente')).toThrow(
      /tarefa não encontrada/i
    );
  });

  describe('Integração com API /api/turmas', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('deve validar helpers de código de turma e ano/semestre', () => {
      expect(normalizarCodigoTurma('  ab12cd34  ')).toBe('AB12CD34');
      expect(isCodigoTurmaValido('ab12cd34')).toBe(true);
      expect(isCodigoTurmaValido('CURTO1')).toBe(false);
      expect(isCodigoTurmaValido('ABCD-1234')).toBe(false);
      expect(obterAnoSemestreAtual()).toMatch(/^\d{4}\.[12]$/);
    });

    it('deve listar turmas via GET /turmas e falhar em resposta inválida', async () => {
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce([
        {
          id: 't1',
          codigo: 'FRUT1234',
          nome: 'Fruticultura Geral',
          professorId: 'p1',
          professorNome: 'Docente',
          uep: 'fruticultura',
          anoSemestre: '2026.2',
          quantidadeAlunos: 3,
          criadaEm: '2026-09-01T10:00:00.000Z',
        },
      ]);

      const turmas = await turmaService.listarTurmasApi();
      expect(getSpy).toHaveBeenCalledWith('/turmas');
      expect(turmas).toHaveLength(1);
      expect(turmas[0].codigo).toBe('FRUT1234');

      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ invalid: true } as unknown as []);
      await expect(turmaService.listarTurmasApi()).rejects.toThrow(/contrato inválido/i);
    });

    it('deve validar entrada e chamar POST /turmas e POST /turmas/entrar', async () => {
      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
        id: 't2',
        codigo: 'POMAR555',
        nome: 'Pomar Aplicado',
        professorId: 'p1',
        professorNome: 'Docente',
        uep: 'fruticultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 0,
        criadaEm: '2026-09-01T10:00:00.000Z',
      });

      await expect(
        turmaService.criarTurmaApi({ nome: '   ', anoSemestre: '2026.2' })
      ).rejects.toThrow(/informe o nome/i);
      await expect(
        turmaService.criarTurmaApi({ nome: 'Pomar', anoSemestre: '  ' })
      ).rejects.toThrow(/informe o ano\/semestre/i);

      await turmaService.criarTurmaApi({ nome: '  Pomar Aplicado  ', anoSemestre: ' 2026.2 ' });
      expect(postSpy).toHaveBeenCalledWith('/turmas', {
        nome: 'Pomar Aplicado',
        anoSemestre: '2026.2',
      });

      await expect(turmaService.entrarPorCodigoApi('INV')).rejects.toThrow(
        /código de turma válido/i
      );

      await turmaService.entrarPorCodigoApi('  pomar555 ');
      expect(postSpy).toHaveBeenCalledWith('/turmas/entrar', { codigo: 'POMAR555' });
    });
  });
});
