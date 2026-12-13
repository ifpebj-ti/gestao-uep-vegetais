import { apiClient } from './apiClient';

export type UnidadeProducao = 'KG' | 'UNIDADE' | 'MACO';

export interface ModeloCultivoApi {
  id: string;
  versao: number;
  cultura: string;
  variedade: string | null;
  categoria?: string;
  cicloDias?: number;
  espacamentoLinhasM: number;
  espacamentoPlantasM: number;
  produtividadeKgPorPlanta: number | null;
  pesoMedioKgPorUnidade: number | null;
  pesoMedioKgPorPlanta: number;
  unidadeProducao: UnidadeProducao;
  fatorAproveitamento: number;
  ativo: boolean;
}

export interface PrevisaoColheitaApi {
  modeloCultivoId: string | null;
  modeloCultivoNome: string | null;
  areaCanteiroM2: number | null;
  plantasEstimadas: number | null;
  previsaoKg: number | null;
  fatorAproveitamento: number | null;
  unidadeProducao: UnidadeProducao | null;
  espacamentoLinhasM: number | null;
  espacamentoPlantasM: number | null;
  produtividadeKgPorPlanta: number | null;
  pesoMedioKgPorUnidade: number | null;
  pesoMedioKgPorPlanta: number | null;
  calculadaEm: string | null;
  aviso: string | null;
}

export interface FichaCampoApi {
  canteiroId: string;
  grupo: string | null;
  turma?: string | null;
  canteiroCodigo: string | null;
  cultura: string | null;
  variedade: string | null;
  dataPlantio: string | null;
  espacamento: string | null;
  plantasPorCanteiro: string | null;
  previsaoColheita: string | null;
  adubacao: string | null;
  controlePragas: string | null;
  limpaCapina: string | null;
  obs: string | null;
  statusEntrega: 'pendente' | 'em_andamento' | 'entregue' | 'devolvida' | 'aprovado' | string;
  dataEntrega: string | null;
  vistoAssinado: boolean;
  dataVisto: string | null;
  parecer: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  produzidoPor?: string | null;
  entreguePor?: string | null;
  aprovadoPor?: string | null;
  cicloProducao?: number;
  justificativaDevolucao?: string | null;
  devolvidoPor?: string | null;
  dataDevolucao?: string | null;
  justificativaReabertura?: string | null;
  reabertoPor?: string | null;
  dataReabertura?: string | null;
  persistida: boolean;
  modeloCultivoId: string | null;
  areaCanteiroM2: number | null;
  plantasPorCanteiroValor: number | null;
  previsaoKg: PrevisaoColheitaApi | null;
  podeAprovar?: boolean;
  podeDevolver?: boolean;
  podeReabrir?: boolean;
}

export interface AlteracaoFichaCampoApi {
  campo: string;
  valorAnterior: string | null;
  valorNovo: string | null;
}

export interface HistoricoFichaCampoApi {
  id: string;
  dataHora: string;
  autorNome: string;
  autorPapel: string;
  alteracoes: AlteracaoFichaCampoApi[];
}

export interface FichaCampoCicloApi {
  id: string;
  canteiroId: string;
  cicloProducao: number;
  cultura: string | null;
  grupo: string | null;
  statusEntrega: string;
  dataEntrega: string | null;
  vistoAssinado: boolean;
  dataVisto: string | null;
  parecer: string | null;
  produzidoPor: string | null;
  entreguePor: string | null;
  aprovadoPor: string | null;
  responsaveisSnapshot: string | null;
  reabertoPor: string | null;
  dataReabertura: string | null;
  justificativaReabertura: string | null;
  arquivadoEm: string;
}

export interface AlunoResumo {
  id: string;
  nome: string;
  email: string;
}

export interface ResponsaveisApi {
  responsaveis: AlunoResumo[];
  versao: number;
}

export type TipoCanteiroApi =
  | 'HORTALICA'
  | 'MEDICINAL'
  | 'COMPOSTEIRA'
  | 'AGUA'
  | 'MINHOCARIO'
  | 'RECEPCAO';

export type TipoFormatoTerrenoApi = 'REAL_UEP' | 'RETANGULAR' | 'PERSONALIZADO';

export interface PosicaoCanteiroApi {
  x: number;
  z: number;
  largura: number;
  comprimento: number;
  rotacao?: number | null;
}

export interface CanteiroResumoApi {
  id: string;
  codigo: string;
  nome: string;
  tipo: TipoCanteiroApi;
  setor: string | null;
  posicao: PosicaoCanteiroApi;
  areaM2: number;
  ativo: boolean;
  versao: number;
  atualizadoEm: string | null;
  cultura: string | null;
  categoria: string | null;
  turma: string | null;
  dataPlantio: string | null;
  cicloDias: number | null;
  diasPlantio: number | null;
  progressoCiclo: number | null;
  statusCiclo: string | null;
  responsaveis: AlunoResumo[];
}

export interface CanteiroDetalheApi {
  id: string;
  codigo: string;
  nome: string;
  tipo: TipoCanteiroApi;
  setor: string | null;
  posicao: PosicaoCanteiroApi;
  areaM2: number;
  ativo: boolean;
  versao: number;
  atualizadoEm: string | null;
  responsaveis: AlunoResumo[];
  ficha: FichaCampoApi | null;
  podeEditar: boolean;
}

export interface CriarCanteiroApi {
  codigo: string;
  nome: string;
  tipo: TipoCanteiroApi;
  setor?: string | null;
  posicao: PosicaoCanteiroApi;
}

export interface AtualizarCanteiroApi extends CriarCanteiroApi {
  versao: number;
}

export interface TerrenoUepApi {
  uep: string;
  nomeArea: string;
  largura: number;
  comprimento: number;
  origemX: number;
  origemZ: number;
  espacamentoGrade: number;
  tipoFormato: TipoFormatoTerrenoApi;
  areaTotalM2: number;
  versao: number;
  atualizadoEm: string | null;
}

export interface AtualizarTerrenoUepApi {
  nomeArea: string;
  largura: number;
  comprimento: number;
  espacamentoGrade?: number;
  tipoFormato?: TipoFormatoTerrenoApi;
  versao: number;
}

export const canteiroService = {
  listarCanteiros(): Promise<CanteiroResumoApi[]> {
    return apiClient.get<CanteiroResumoApi[]>('/canteiros');
  },

  buscarCanteiro(canteiroId: string): Promise<CanteiroDetalheApi> {
    return apiClient.get<CanteiroDetalheApi>(`/canteiros/${encodeURIComponent(canteiroId)}`);
  },

  criarCanteiro(dados: CriarCanteiroApi): Promise<CanteiroResumoApi> {
    return apiClient.post<CanteiroResumoApi>('/canteiros', dados);
  },

  atualizarCanteiro(canteiroId: string, dados: AtualizarCanteiroApi): Promise<CanteiroResumoApi> {
    return apiClient.put<CanteiroResumoApi>(
      `/canteiros/${encodeURIComponent(canteiroId)}`,
      dados,
    );
  },

  desativarCanteiro(canteiroId: string, versao: number): Promise<void> {
    return apiClient
      .delete<void>(
        `/canteiros/${encodeURIComponent(canteiroId)}?versao=${encodeURIComponent(String(versao))}`,
      )
      .then(() => undefined);
  },

  getTerrenoOlericultura(): Promise<TerrenoUepApi> {
    return apiClient.get<TerrenoUepApi>('/olericultura/terreno');
  },

  atualizarTerrenoOlericultura(dados: AtualizarTerrenoUepApi): Promise<TerrenoUepApi> {
    return apiClient.put<TerrenoUepApi>('/olericultura/terreno', dados);
  },

  getHistorico(canteiroId: string): Promise<HistoricoFichaCampoApi[]> {
    return apiClient.get<HistoricoFichaCampoApi[]>(`/canteiros/${canteiroId}/historico`);
  },

  getCiclos(canteiroId: string): Promise<FichaCampoCicloApi[]> {
    return apiClient.get<FichaCampoCicloApi[]>(`/canteiros/${canteiroId}/ciclos`);
  },

  getFicha(canteiroId: string): Promise<FichaCampoApi> {
    return apiClient.get<FichaCampoApi>(`/canteiros/${canteiroId}/ficha`);
  },

  saveFicha(canteiroId: string, ficha: FichaCampoApi): Promise<FichaCampoApi> {
    return apiClient.put<FichaCampoApi>(`/canteiros/${canteiroId}/ficha`, {
      grupo: ficha.grupo,
      turma: ficha.turma,
      canteiroCodigo: ficha.canteiroCodigo,
      cultura: ficha.cultura,
      dataPlantio: ficha.dataPlantio,
      espacamento: ficha.espacamento,
      plantasPorCanteiro: ficha.plantasPorCanteiro,
      adubacao: ficha.adubacao,
      controlePragas: ficha.controlePragas,
      limpaCapina: ficha.limpaCapina,
      obs: ficha.obs,
      modeloCultivoId: ficha.modeloCultivoId,
      areaCanteiroM2: ficha.areaCanteiroM2,
      plantasPorCanteiroValor: ficha.plantasPorCanteiroValor,
    });
  },

  entregarFicha(canteiroId: string): Promise<FichaCampoApi> {
    return apiClient.post<FichaCampoApi>(`/canteiros/${canteiroId}/ficha/entrega`);
  },

  devolverFicha(canteiroId: string, justificativa: string): Promise<FichaCampoApi> {
    return apiClient.post<FichaCampoApi>(`/canteiros/${canteiroId}/ficha/devolucao`, { justificativa });
  },

  aprovarFicha(canteiroId: string, parecer: string): Promise<FichaCampoApi> {
    return apiClient.post<FichaCampoApi>(`/canteiros/${canteiroId}/ficha/aprovacao`, { parecer });
  },

  reabrirFicha(canteiroId: string, justificativa: string): Promise<FichaCampoApi> {
    return apiClient.post<FichaCampoApi>(`/canteiros/${canteiroId}/ficha/reabertura`, { justificativa });
  },

  getModelosCultivo(): Promise<ModeloCultivoApi[]> {
    return apiClient.get<ModeloCultivoApi[]>('/modelos-cultivo');
  },

  createModeloCultivo(
    modelo: Omit<ModeloCultivoApi, 'id' | 'ativo' | 'versao'> & { ativo?: boolean },
  ): Promise<ModeloCultivoApi> {
    return apiClient.post<ModeloCultivoApi>('/modelos-cultivo', modelo);
  },

  updateModeloCultivo(
    id: string,
    modelo: Omit<ModeloCultivoApi, 'id' | 'ativo'> & { ativo?: boolean },
  ): Promise<ModeloCultivoApi> {
    return apiClient.put<ModeloCultivoApi>(`/modelos-cultivo/${id}`, modelo);
  },

  getResponsaveis(canteiroId: string): Promise<ResponsaveisApi> {
    return apiClient.get<ResponsaveisApi>(`/canteiros/${canteiroId}/responsaveis`);
  },

  getAlunos(): Promise<AlunoResumo[]> {
    return apiClient.get<AlunoResumo[]>('/usuarios/alunos');
  },

  saveResponsaveis(canteiroId: string, alunoIds: string[], versao: number, confirmarRemocao = false): Promise<ResponsaveisApi> {
    return apiClient.put<ResponsaveisApi>(`/canteiros/${canteiroId}/responsaveis`, {
      alunoIds, versao, confirmarRemocao,
    });
  },
};
