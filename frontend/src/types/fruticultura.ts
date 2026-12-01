export type TipoQuadraPomar = 'fruteira' | 'videira' | 'equipamento';
export type TipoFruteira =
  | 'goiaba'
  | 'banana'
  | 'manga'
  | 'coco'
  | 'uva'
  | 'citros'
  | 'graviola'
  | 'pitaya'
  | 'equipamento';
export type EstadoPlantaPomar = 'ativa' | 'inativa' | 'removida';
export type TipoManejoPomar = 'poda' | 'irrigacao' | 'adubacao' | 'colheita' | 'controle_pragas' | 'outro';
export type SituacaoManejoPomar = 'planejado' | 'concluido' | 'cancelado';
export type CategoriaEquipamentoPomar = 'ferramenta' | 'insumo' | 'epi' | 'irrigacao' | 'colheita';
export type EstadoEquipamentoPomar = 'excelente' | 'bom' | 'necessita_manutencao';

export interface PlantaPomarApi {
  id: string;
  quadraId: string;
  codigo: string;
  cultura: string;
  coluna: number;
  linha: number;
  estado: EstadoPlantaPomar;
  criadoEm?: string;
  atualizadoEm?: string;
}

export type PlantaPomarInput = Omit<PlantaPomarApi, 'id' | 'quadraId' | 'criadoEm' | 'atualizadoEm'>;

export interface ResponsavelPomarApi {
  id: string;
  nome: string;
  email: string;
}

export interface QuadraPomarApi {
  id: string;
  codigo: string;
  nome: string;
  uep: 'fruticultura';
  tipo: TipoQuadraPomar;
  tipoFruteira: TipoFruteira;
  culturas: string[];
  origemXPx: number;
  origemYPx: number;
  colunas: number;
  linhas: number;
  passoXPx: number;
  passoYPx: number;
  larguraPx: number;
  alturaPx: number;
  rotacaoGraus: number;
  ativo: boolean;
  versao: number;
  criadoEm?: string;
  atualizadoEm?: string;
  plantas: PlantaPomarApi[];
  responsaveis: ResponsavelPomarApi[];
  podeEditar: boolean;
}

export type QuadraPomarInput = Omit<
  QuadraPomarApi,
  'id' | 'uep' | 'ativo' | 'versao' | 'criadoEm' | 'atualizadoEm' | 'plantas' | 'responsaveis' | 'podeEditar'
> & { versao?: number };

export interface EquipamentoPomarApi {
  id: string;
  nome: string;
  categoria: CategoriaEquipamentoPomar;
  quantidadeTotal: number;
  quantidadeDisponivel: number;
  unidade: string;
  estado: EstadoEquipamentoPomar;
  localizacao: string;
  ultimaManutencao?: string;
  ativo: boolean;
  versao: number;
}

export type EquipamentoPomarInput = Omit<EquipamentoPomarApi, 'id' | 'ativo' | 'versao'> & { versao?: number };

export interface ManejoPomarApi {
  id: string;
  quadraId: string;
  plantaId?: string;
  tipo: TipoManejoPomar;
  descricao: string;
  realizadoEm: string;
  situacao: SituacaoManejoPomar;
  responsavelId: string;
  responsavelNome: string;
}

export type ManejoPomarInput = Omit<ManejoPomarApi, 'id' | 'quadraId' | 'responsavelId' | 'responsavelNome'>;

export interface QuadraPomarResponsaveisInput {
  alunoIds: string[];
}
