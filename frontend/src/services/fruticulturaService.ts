import { ApiError, apiClient } from './apiClient';
import {
  EquipamentoPomarApi,
  EquipamentoPomarInput,
  ManejoPomarApi,
  ManejoPomarInput,
  PlantaPomarApi,
  PlantaPomarInput,
  QuadraPomarApi,
  QuadraPomarInput,
  QuadraPomarResponsaveisInput,
  ResponsavelPomarApi,
  TerrenoPomarApi,
  TerrenoPomarInput,
} from '../types/fruticultura';

export type FruticulturaConflictCode =
  | 'CONFLITO_VERSAO'
  | 'CODIGO_DUPLICADO'
  | 'POSICAO_OCUPADA'
  | 'CONFLITO';

export class FruticulturaConflictError extends Error {
  readonly status = 409;
  readonly code: FruticulturaConflictCode;
  readonly data: unknown;

  constructor(
    message = 'Conflito ao atualizar o recurso.',
    data?: unknown,
    code: FruticulturaConflictCode = 'CONFLITO_VERSAO'
  ) {
    super(message);
    this.name = 'FruticulturaConflictError';
    this.code = code;
    this.data = data;
  }

  get isVersionConflict(): boolean {
    return this.code === 'CONFLITO_VERSAO';
  }

  get isDuplicateCode(): boolean {
    return this.code === 'CODIGO_DUPLICADO';
  }

  get isPositionOccupied(): boolean {
    return this.code === 'POSICAO_OCUPADA';
  }
}

export class FruticulturaInvalidResponseError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(message = 'Resposta inválida recebida da API de Fruticultura.', status = 200, data?: unknown) {
    super(message);
    this.name = 'FruticulturaInvalidResponseError';
    this.status = status;
    this.data = data;
  }
}

function resolveConflictCode(rawCode: unknown): FruticulturaConflictCode {
  if (rawCode === 'CONFLITO_VERSAO' || rawCode === 'CODIGO_DUPLICADO' || rawCode === 'POSICAO_OCUPADA') {
    return rawCode;
  }
  return 'CONFLITO';
}

function mapError(error: unknown): never {
  if (error instanceof FruticulturaConflictError || error instanceof FruticulturaInvalidResponseError) {
    throw error;
  }
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_RESPONSE') {
      throw new FruticulturaInvalidResponseError(error.message, error.status, error.data);
    }
    if (error.status === 409) {
      const data = error.data as { codigo?: unknown; erro?: string } | null;
      const code = resolveConflictCode(data?.codigo ?? error.code);
      const fallbackMessage =
        code === 'CONFLITO_VERSAO'
          ? 'O recurso foi alterado por outra sessão. Recarregue os dados.'
          : code === 'CODIGO_DUPLICADO'
            ? 'Já existe um registro ativo com o código informado.'
            : code === 'POSICAO_OCUPADA'
              ? 'Já existe uma planta cadastrada nesta posição da quadra.'
              : 'Conflito ao processar a operação.';
      throw new FruticulturaConflictError(data?.erro || fallbackMessage, data, code);
    }
  }
  throw error;
}

function assertArrayResponse<T>(payload: unknown, contexto: string): T[] {
  if (!Array.isArray(payload)) {
    throw new FruticulturaInvalidResponseError(
      `Contrato inválido em ${contexto}: esperada uma lista.`,
      200,
      payload
    );
  }
  return payload as T[];
}

function assertEntityResponse<T extends { id: string }>(payload: unknown, contexto: string): T {
  if (!payload || typeof payload !== 'object' || typeof (payload as { id?: unknown }).id !== 'string') {
    throw new FruticulturaInvalidResponseError(
      `Contrato inválido em ${contexto}: objeto com identificador ausente.`,
      200,
      payload
    );
  }
  return payload as T;
}

function assertTerrenoResponse(payload: unknown, contexto: string): TerrenoPomarApi {
  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof (payload as { largura?: unknown }).largura !== 'number' ||
    typeof (payload as { comprimento?: unknown }).comprimento !== 'number'
  ) {
    throw new FruticulturaInvalidResponseError(
      `Contrato inválido em ${contexto}: dimensões do terreno ausentes.`,
      200,
      payload
    );
  }
  return payload as TerrenoPomarApi;
}

async function executeRequest<T>(request: Promise<T>, validate?: (value: unknown) => T): Promise<T> {
  try {
    const result = await request;
    return validate ? validate(result) : result;
  } catch (error) {
    return mapError(error);
  }
}

export const fruticulturaService = {
  obterTerreno(): Promise<TerrenoPomarApi> {
    return executeRequest(
      apiClient.get<TerrenoPomarApi>('/fruticultura/terreno'),
      (data) => assertTerrenoResponse(data, 'obterTerreno')
    );
  },

  atualizarTerreno(input: TerrenoPomarInput): Promise<TerrenoPomarApi> {
    return executeRequest(
      apiClient.put<TerrenoPomarApi>('/fruticultura/terreno', input),
      (data) => assertTerrenoResponse(data, 'atualizarTerreno')
    );
  },

  listarQuadras(): Promise<QuadraPomarApi[]> {
    return executeRequest(
      apiClient.get<QuadraPomarApi[]>('/fruticultura/quadras'),
      (data) => assertArrayResponse<QuadraPomarApi>(data, 'listarQuadras')
    );
  },

  buscarQuadra(id: string): Promise<QuadraPomarApi> {
    return executeRequest(
      apiClient.get<QuadraPomarApi>(`/fruticultura/quadras/${encodeURIComponent(id)}`),
      (data) => assertEntityResponse<QuadraPomarApi>(data, 'buscarQuadra')
    );
  },

  criarQuadra(input: QuadraPomarInput): Promise<QuadraPomarApi> {
    return executeRequest(
      apiClient.post<QuadraPomarApi>('/fruticultura/quadras', input),
      (data) => assertEntityResponse<QuadraPomarApi>(data, 'criarQuadra')
    );
  },

  atualizarQuadra(id: string, input: QuadraPomarInput): Promise<QuadraPomarApi> {
    return executeRequest(
      apiClient.put<QuadraPomarApi>(`/fruticultura/quadras/${encodeURIComponent(id)}`, input),
      (data) => assertEntityResponse<QuadraPomarApi>(data, 'atualizarQuadra')
    );
  },

  removerQuadra(id: string): Promise<void> {
    return executeRequest(
      apiClient.delete<void>(`/fruticultura/quadras/${encodeURIComponent(id)}`).then(() => undefined)
    );
  },

  substituirResponsaveis(id: string, input: QuadraPomarResponsaveisInput): Promise<ResponsavelPomarApi[]> {
    return executeRequest(
      apiClient.put<ResponsavelPomarApi[]>(
        `/fruticultura/quadras/${encodeURIComponent(id)}/responsaveis`,
        input
      ),
      (data) => assertArrayResponse<ResponsavelPomarApi>(data, 'substituirResponsaveis')
    );
  },

  listarPlantas(quadraId: string): Promise<PlantaPomarApi[]> {
    return executeRequest(
      apiClient.get<PlantaPomarApi[]>(`/fruticultura/quadras/${encodeURIComponent(quadraId)}/plantas`),
      (data) => assertArrayResponse<PlantaPomarApi>(data, 'listarPlantas')
    );
  },

  criarPlanta(quadraId: string, input: PlantaPomarInput): Promise<PlantaPomarApi> {
    return executeRequest(
      apiClient.post<PlantaPomarApi>(`/fruticultura/quadras/${encodeURIComponent(quadraId)}/plantas`, input),
      (data) => assertEntityResponse<PlantaPomarApi>(data, 'criarPlanta')
    );
  },

  atualizarPlanta(id: string, input: PlantaPomarInput): Promise<PlantaPomarApi> {
    return executeRequest(
      apiClient.put<PlantaPomarApi>(`/fruticultura/plantas/${encodeURIComponent(id)}`, input),
      (data) => assertEntityResponse<PlantaPomarApi>(data, 'atualizarPlanta')
    );
  },

  listarManejos(quadraId: string): Promise<ManejoPomarApi[]> {
    return executeRequest(
      apiClient.get<ManejoPomarApi[]>(`/fruticultura/quadras/${encodeURIComponent(quadraId)}/manejos`),
      (data) => assertArrayResponse<ManejoPomarApi>(data, 'listarManejos')
    );
  },

  criarManejo(quadraId: string, input: ManejoPomarInput): Promise<ManejoPomarApi> {
    return executeRequest(
      apiClient.post<ManejoPomarApi>(`/fruticultura/quadras/${encodeURIComponent(quadraId)}/manejos`, input),
      (data) => assertEntityResponse<ManejoPomarApi>(data, 'criarManejo')
    );
  },

  removerManejo(id: string): Promise<void> {
    return executeRequest(
      apiClient.delete<void>(`/fruticultura/manejos/${encodeURIComponent(id)}`).then(() => undefined)
    );
  },

  listarEquipamentos(): Promise<EquipamentoPomarApi[]> {
    return executeRequest(
      apiClient.get<EquipamentoPomarApi[]>('/fruticultura/equipamentos'),
      (data) => assertArrayResponse<EquipamentoPomarApi>(data, 'listarEquipamentos')
    );
  },

  criarEquipamento(input: EquipamentoPomarInput): Promise<EquipamentoPomarApi> {
    return executeRequest(
      apiClient.post<EquipamentoPomarApi>('/fruticultura/equipamentos', input),
      (data) => assertEntityResponse<EquipamentoPomarApi>(data, 'criarEquipamento')
    );
  },

  atualizarEquipamento(id: string, input: EquipamentoPomarInput): Promise<EquipamentoPomarApi> {
    return executeRequest(
      apiClient.put<EquipamentoPomarApi>(`/fruticultura/equipamentos/${encodeURIComponent(id)}`, input),
      (data) => assertEntityResponse<EquipamentoPomarApi>(data, 'atualizarEquipamento')
    );
  },

  removerEquipamento(id: string): Promise<void> {
    return executeRequest(
      apiClient.delete<void>(`/fruticultura/equipamentos/${encodeURIComponent(id)}`).then(() => undefined)
    );
  },
};

export {
  brDateToIsoDate,
  categoriaEquipamentoToLabel,
  equipamentoApiToMaterialCompat,
  estadoEquipamentoToLabel,
  isoDateToBrDate,
  labelToCategoriaEquipamento,
  labelToEstadoEquipamento,
  materialCompatToEquipamentoInput,
  quadraApiToLayoutCompat,
  quadraLayoutCompatToInput,
} from '../types/fruticultura';
