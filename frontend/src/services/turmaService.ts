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

export interface TarefaAluno {
  id: string;
  canteiroId: string;
  turmaId?: string | null;
  alunoEmail: string;
  alunoNome: string;
  titulo: string;
  descricao?: string | null;
  tipo: 'preparo' | 'semeadura' | 'irrigacao' | 'tratos' | 'adubacao' | 'colheita' | 'outro';
  dataLimite?: string | null;
  concluida: boolean;
  concluidaEm?: string | null;
  vistoProfessor: boolean;
  vistoPor?: string | null;
  criadaEm: string;
}

const CODIGO_TURMA_REGEX = /^[A-Z0-9]{8}$/;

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
  // TAREFAS PRÁTICAS DOS ALUNOS — PERSISTIDAS NO BACKEND (/api/tarefas)
  // --------------------------------------------------------------------------
  async listarTarefas(canteiroId?: string): Promise<TarefaAluno[]> {
    const query = canteiroId ? `?canteiroId=${encodeURIComponent(canteiroId)}` : '';
    const dados = await apiClient.get<TarefaAluno[]>(`/tarefas${query}`);
    return Array.isArray(dados) ? dados : [];
  },

  async criarTarefa(dados: {
    canteiroId: string;
    titulo: string;
    descricao?: string;
    tipo: TarefaAluno['tipo'];
    dataLimite?: string;
  }): Promise<TarefaAluno> {
    const titulo = dados.titulo.trim();
    if (!titulo) {
      throw new Error('Informe o título da tarefa a ser executada.');
    }

    return apiClient.post<TarefaAluno>('/tarefas', {
      canteiroId: dados.canteiroId,
      titulo,
      descricao: dados.descricao?.trim() || null,
      tipo: dados.tipo,
      dataLimite: dados.dataLimite || null,
    });
  },

  async alternarStatusTarefa(id: string, concluida: boolean): Promise<TarefaAluno> {
    return apiClient.put<TarefaAluno>(`/tarefas/${encodeURIComponent(id)}/status`, {
      concluida,
    });
  },

  async removerTarefa(id: string): Promise<void> {
    await apiClient.delete(`/tarefas/${encodeURIComponent(id)}`);
  },

  async darVistoProfessor(id: string): Promise<TarefaAluno> {
    return apiClient.put<TarefaAluno>(`/tarefas/${encodeURIComponent(id)}/visto`, {});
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
    if (!CODIGO_TURMA_REGEX.test(normalizado)) {
      throw new Error('Informe um código de turma válido com 8 letras ou números.');
    }

    return apiClient.post<TurmaApi>('/turmas/entrar', { codigo: normalizado });
  },
};
