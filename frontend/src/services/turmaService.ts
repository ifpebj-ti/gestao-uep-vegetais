import { UepType } from '../types/uep';
import { ApiError, apiClient } from './apiClient';

export interface Turma {
  id: string;
  codigo: string;
  nome: string;
  professorId: string;
  professorNome: string;
  uep: UepType;
  anoSemestre: string;
  quantidadeAlunos: number;
  criadaEm: string;
}

export interface CriarTurmaInput {
  nome: string;
  anoSemestre: string;
}

// Compatibilidade de contrato para as telas de Fruticultura da PR #285.
// O contrato autoritativo continua sendo o mesmo da main e usa a API do backend.
export type TurmaApi = Turma;
export type CriarTurmaApiInput = CriarTurmaInput;

const CODIGO_TURMA_API_REGEX = /^[A-Z0-9]{8}$/;

export interface TarefaAluno {
  id: string;
  canteiroId: string;
  turmaId: string;
  alunoEmail: string;
  alunoNome: string;
  titulo: string;
  descricao?: string;
  tipo: 'preparo' | 'semeadura' | 'irrigacao' | 'tratos' | 'adubacao' | 'colheita' | 'outro';
  dataLimite?: string;
  concluida: boolean;
  concluidaEm?: string;
  vistoProfessor: boolean;
  vistoPor?: string;
  criadaEm: string;
}

export interface RegistroHistoricoAluno {
  id: string;
  canteiroId: string;
  alunoEmail: string;
  alunoNome: string;
  acao: string;
  detalhes: string;
  dataHora: string;
}

const STORAGE_KEY_TAREFAS = 'terrarium_tarefas_alunos';
const STORAGE_KEY_HISTORICO = 'terrarium_historico_alunos';
const CODIGO_TURMA_REGEX = /^[A-Z0-9]{8}$/;

function lerJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function salvarJSON<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Storage access fallback
  }
}

function gerarIdLocal(prefixo: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefixo}-${crypto.randomUUID()}`;
  }
  return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function obterAnoSemestreAtual(): string {
  const agora = new Date();
  const semestre = agora.getMonth() < 6 ? 1 : 2;
  return `${agora.getFullYear()}.${semestre}`;
}

export function normalizarCodigoTurma(codigo: string): string {
  return codigo.trim().toUpperCase();
}

export function isCodigoTurmaValido(codigo: string): boolean {
  return CODIGO_TURMA_REGEX.test(normalizarCodigoTurma(codigo));
}

export const turmaService = {
  /**
   * Lista as turmas autorizadas para o usuário autenticado a partir da API (/api/turmas).
   * O backend filtra automaticamente por papel (ADMIN, PROFESSOR ou ALUNO) e UEP.
   */
  async listarTurmas(): Promise<Turma[]> {
    const dados = await apiClient.get<Turma[]>('/turmas');
    return Array.isArray(dados) ? dados : [];
  },

  /**
   * Cria uma nova turma vinculada ao professor autenticado e à sua UEP persistida no servidor.
   */
  async criarTurma(dados: CriarTurmaInput): Promise<Turma> {
    const nome = dados.nome.trim();
    const anoSemestre = dados.anoSemestre.trim();
    if (!nome) {
      throw new Error('Informe o nome da turma.');
    }
    if (!anoSemestre) {
      throw new Error('Informe o ano/semestre da turma.');
    }

    return apiClient.post<Turma>('/turmas', {
      nome,
      anoSemestre,
    });
  },

  /**
   * Vincula o aluno autenticado a uma turma pelo código oficial de 8 caracteres (POST /api/turmas/entrar).
   */
  async entrarPorCodigo(codigo: string): Promise<Turma> {
    const normalizado = normalizarCodigoTurma(codigo);
    if (!CODIGO_TURMA_REGEX.test(normalizado)) {
      throw new Error('Informe um código de turma válido com 8 letras ou números.');
    }

    return apiClient.post<Turma>('/turmas/entrar', { codigo: normalizado });
  },

  // --------------------------------------------------------------------------
  // SUB-RECURSOS SEM ENDPOINT DEDICADO NO BACKEND (SEM SEEDS OU DADOS FICTÍCIOS)
  // --------------------------------------------------------------------------
  listarTarefas(canteiroId?: string, alunoEmail?: string): TarefaAluno[] {
    const tarefas = lerJSON<TarefaAluno[]>(STORAGE_KEY_TAREFAS, []);
    if (!Array.isArray(tarefas)) return [];

    return tarefas.filter((t) => {
      const matchCanteiro = !canteiroId || t.canteiroId === canteiroId;
      const matchAluno = !alunoEmail || t.alunoEmail.toLowerCase() === alunoEmail.toLowerCase();
      return matchCanteiro && matchAluno;
    });
  },

  criarTarefa(dados: {
    canteiroId: string;
    turmaId: string;
    alunoEmail: string;
    alunoNome: string;
    titulo: string;
    descricao?: string;
    tipo: TarefaAluno['tipo'];
    dataLimite?: string;
  }): TarefaAluno {
    const nova: TarefaAluno = {
      id: gerarIdLocal('tar'),
      canteiroId: dados.canteiroId,
      turmaId: dados.turmaId,
      alunoEmail: dados.alunoEmail,
      alunoNome: dados.alunoNome,
      titulo: dados.titulo.trim(),
      descricao: dados.descricao?.trim(),
      tipo: dados.tipo,
      dataLimite: dados.dataLimite,
      concluida: false,
      vistoProfessor: false,
      criadaEm: new Date().toISOString(),
    };

    const todas = lerJSON<TarefaAluno[]>(STORAGE_KEY_TAREFAS, []);
    salvarJSON(STORAGE_KEY_TAREFAS, [nova, ...todas]);

    this.registrarAcaoHistorico({
      canteiroId: dados.canteiroId,
      alunoEmail: dados.alunoEmail,
      alunoNome: dados.alunoNome,
      acao: 'Nova Tarefa Planejada',
      detalhes: `Criou a tarefa "${nova.titulo}" para o canteiro.`,
    });

    return nova;
  },

  alternarStatusTarefa(id: string, concluida: boolean, alunoNome: string): TarefaAluno {
    const todas = lerJSON<TarefaAluno[]>(STORAGE_KEY_TAREFAS, []);
    const index = todas.findIndex((t) => t.id === id);
    if (index === -1) throw new Error('Tarefa não encontrada');

    const atual = todas[index];
    const atualizada: TarefaAluno = {
      ...atual,
      concluida,
      concluidaEm: concluida ? new Date().toISOString() : undefined,
    };
    todas[index] = atualizada;
    salvarJSON(STORAGE_KEY_TAREFAS, todas);

    this.registrarAcaoHistorico({
      canteiroId: atual.canteiroId,
      alunoEmail: atual.alunoEmail,
      alunoNome,
      acao: concluida ? 'Tarefa Concluída' : 'Tarefa Reaberta',
      detalhes: `${concluida ? 'Concluiu' : 'Reabriu'} a tarefa "${atual.titulo}".`,
    });

    return atualizada;
  },

  removerTarefa(id: string): void {
    const todas = lerJSON<TarefaAluno[]>(STORAGE_KEY_TAREFAS, []);
    salvarJSON(STORAGE_KEY_TAREFAS, todas.filter((t) => t.id !== id));
  },

  darVistoProfessor(id: string, professorNome: string): TarefaAluno {
    const todas = lerJSON<TarefaAluno[]>(STORAGE_KEY_TAREFAS, []);
    const index = todas.findIndex((t) => t.id === id);
    if (index === -1) throw new Error('Tarefa não encontrada');

    const atualizada: TarefaAluno = {
      ...todas[index],
      vistoProfessor: true,
      vistoPor: professorNome,
    };
    todas[index] = atualizada;
    salvarJSON(STORAGE_KEY_TAREFAS, todas);
    return atualizada;
  },

  listarHistorico(canteiroId: string): RegistroHistoricoAluno[] {
    const historico = lerJSON<RegistroHistoricoAluno[]>(STORAGE_KEY_HISTORICO, []);
    if (!Array.isArray(historico)) return [];

    return historico.filter((h) => !canteiroId || h.canteiroId === canteiroId);
  },

  registrarAcaoHistorico(dados: {
    canteiroId: string;
    alunoEmail: string;
    alunoNome: string;
    acao: string;
    detalhes: string;
  }): void {
    const novo: RegistroHistoricoAluno = {
      id: gerarIdLocal('hist'),
      canteiroId: dados.canteiroId,
      alunoEmail: dados.alunoEmail,
      alunoNome: dados.alunoNome,
      acao: dados.acao,
      detalhes: dados.detalhes,
      dataHora: new Date().toISOString(),
    };

    const todos = lerJSON<RegistroHistoricoAluno[]>(STORAGE_KEY_HISTORICO, []);
    salvarJSON(STORAGE_KEY_HISTORICO, [novo, ...todos]);
  },

  async listarTurmasApi(): Promise<TurmaApi[]> {
    const dados = await apiClient.get<TurmaApi[]>('/turmas');
    if (!Array.isArray(dados)) {
      throw new ApiError(
        'Contrato inválido recebido da API de turmas.',
        200,
        dados,
        'INVALID_RESPONSE'
      );
    }
    return dados;
  },

  async criarTurmaApi(dados: CriarTurmaApiInput): Promise<TurmaApi> {
    const nome = dados.nome.trim();
    const anoSemestre = dados.anoSemestre.trim();
    if (!nome) {
      throw new Error('Informe o nome da turma.');
    }
    if (nome.length > 120) {
      throw new Error('O nome da turma deve ter no máximo 120 caracteres.');
    }
    if (!anoSemestre) {
      throw new Error('Informe o ano/semestre da turma.');
    }
    if (anoSemestre.length > 20) {
      throw new Error('O ano/semestre deve ter no máximo 20 caracteres.');
    }

    return apiClient.post<TurmaApi>('/turmas', { nome, anoSemestre });
  },

  async entrarPorCodigoApi(codigo: string): Promise<TurmaApi> {
    const normalizado = normalizarCodigoTurma(codigo);
    if (!CODIGO_TURMA_API_REGEX.test(normalizado)) {
      throw new Error('Informe um código de turma válido com 8 letras ou números.');
    }

    return apiClient.post<TurmaApi>('/turmas/entrar', { codigo: normalizado });
  },
};
