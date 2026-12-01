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
} from '../types/fruticultura';

export class FruticulturaConflictError extends Error {
  readonly status = 409;
  readonly data: unknown;

  constructor(message = 'O recurso foi alterado por outra sessão. Recarregue os dados.', data?: unknown) {
    super(message);
    this.name = 'FruticulturaConflictError';
    this.data = data;
  }
}

function mapError(error: unknown): never {
  if (error instanceof ApiError && error.status === 409) {
    const data = error.data as { erro?: string } | null;
    throw new FruticulturaConflictError(data?.erro, data);
  }
  throw error;
}

async function withConflictMapping<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    return mapError(error);
  }
}

export const fruticulturaService = {
  listarQuadras(): Promise<QuadraPomarApi[]> {
    return withConflictMapping(apiClient.get<QuadraPomarApi[]>('/api/fruticultura/quadras'));
  },

  buscarQuadra(id: string): Promise<QuadraPomarApi> {
    return withConflictMapping(apiClient.get<QuadraPomarApi>(`/api/fruticultura/quadras/${encodeURIComponent(id)}`));
  },

  criarQuadra(input: QuadraPomarInput): Promise<QuadraPomarApi> {
    return withConflictMapping(apiClient.post<QuadraPomarApi>('/api/fruticultura/quadras', input));
  },

  atualizarQuadra(id: string, input: QuadraPomarInput): Promise<QuadraPomarApi> {
    return withConflictMapping(
      apiClient.put<QuadraPomarApi>(`/api/fruticultura/quadras/${encodeURIComponent(id)}`, input)
    );
  },

  removerQuadra(id: string): Promise<void> {
    return withConflictMapping(apiClient.delete<void>(`/api/fruticultura/quadras/${encodeURIComponent(id)}`));
  },

  substituirResponsaveis(id: string, input: QuadraPomarResponsaveisInput): Promise<unknown[]> {
    return withConflictMapping(
      apiClient.put<unknown[]>(`/api/fruticultura/quadras/${encodeURIComponent(id)}/responsaveis`, input)
    );
  },

  listarPlantas(quadraId: string): Promise<PlantaPomarApi[]> {
    return withConflictMapping(
      apiClient.get<PlantaPomarApi[]>(`/api/fruticultura/quadras/${encodeURIComponent(quadraId)}/plantas`)
    );
  },

  criarPlanta(quadraId: string, input: PlantaPomarInput): Promise<PlantaPomarApi> {
    return withConflictMapping(
      apiClient.post<PlantaPomarApi>(`/api/fruticultura/quadras/${encodeURIComponent(quadraId)}/plantas`, input)
    );
  },

  atualizarPlanta(id: string, input: PlantaPomarInput): Promise<PlantaPomarApi> {
    return withConflictMapping(apiClient.put<PlantaPomarApi>(`/api/fruticultura/plantas/${encodeURIComponent(id)}`, input));
  },

  listarManejos(quadraId: string): Promise<ManejoPomarApi[]> {
    return withConflictMapping(
      apiClient.get<ManejoPomarApi[]>(`/api/fruticultura/quadras/${encodeURIComponent(quadraId)}/manejos`)
    );
  },

  criarManejo(quadraId: string, input: ManejoPomarInput): Promise<ManejoPomarApi> {
    return withConflictMapping(
      apiClient.post<ManejoPomarApi>(`/api/fruticultura/quadras/${encodeURIComponent(quadraId)}/manejos`, input)
    );
  },

  listarEquipamentos(): Promise<EquipamentoPomarApi[]> {
    return withConflictMapping(apiClient.get<EquipamentoPomarApi[]>('/api/fruticultura/equipamentos'));
  },

  criarEquipamento(input: EquipamentoPomarInput): Promise<EquipamentoPomarApi> {
    return withConflictMapping(apiClient.post<EquipamentoPomarApi>('/api/fruticultura/equipamentos', input));
  },

  atualizarEquipamento(id: string, input: EquipamentoPomarInput): Promise<EquipamentoPomarApi> {
    return withConflictMapping(apiClient.put<EquipamentoPomarApi>(`/api/fruticultura/equipamentos/${encodeURIComponent(id)}`, input));
  },
};
