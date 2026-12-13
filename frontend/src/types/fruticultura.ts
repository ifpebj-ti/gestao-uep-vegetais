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

export type CategoriaEquipamentoLabel = 'Ferramenta' | 'Insumo' | 'EPI' | 'Irrigação' | 'Colheita';
export type EstadoEquipamentoLabel = 'Excelente' | 'Bom' | 'Necessita Manutenção';

export interface PlantaPomarApi {
  id: string;
  quadraId: string;
  codigo: string;
  cultura: string;
  coluna: number;
  linha: number;
  estado: EstadoPlantaPomar;
  versao: number;
  criadoEm?: string;
  atualizadoEm?: string;
}

export type PlantaPomarInput = Omit<
  PlantaPomarApi,
  'id' | 'quadraId' | 'versao' | 'criadoEm' | 'atualizadoEm'
> & { versao?: number };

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
  uep: 'fruticultura';
  nome: string;
  categoria: CategoriaEquipamentoPomar;
  quantidadeTotal: number;
  quantidadeDisponivel: number;
  unidade: string;
  estado: EstadoEquipamentoPomar;
  localizacao: string;
  ultimaManutencao?: string | null;
  ativo: boolean;
  versao: number;
}

export type EquipamentoPomarInput = Omit<EquipamentoPomarApi, 'id' | 'uep' | 'ativo' | 'versao'> & {
  versao?: number;
};

export interface ManejoPomarApi {
  id: string;
  quadraId: string;
  plantaId?: string | null;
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

export interface TerrenoPomarApi {
  uep: 'fruticultura';
  nomeArea: string;
  largura: number;
  comprimento: number;
  origemX: number;
  origemZ: number;
  espacamentoGrade: number;
  tipoFormato: 'REAL_UEP' | 'RETANGULAR' | 'PERSONALIZADO';
  areaTotalM2: number;
  versao: number;
  atualizadoEm?: string;
}

export interface TerrenoPomarInput {
  nomeArea: string;
  largura: number;
  comprimento: number;
  espacamentoGrade?: number;
  tipoFormato?: 'REAL_UEP' | 'RETANGULAR' | 'PERSONALIZADO';
  versao: number;
}

/**
 * Contrato de compatibilidade com a interface visual do Pomar (PR #227).
 * Mapeia explicitamente origemPx ({ x, y }) e passoX/passoY sem alterar valores de dominio.
 */
export interface QuadraPomarLayoutCompat {
  id: string;
  codigo: string;
  nome: string;
  culturas: string[];
  tipoFruteira: TipoFruteira;
  tipo: TipoQuadraPomar;
  origemPx: { x: number; y: number };
  colunas: number;
  linhas: number;
  passoX: number;
  passoY: number;
  larguraPx: number;
  alturaPx: number;
  rotacaoGraus: number;
  versao: number;
  podeEditar: boolean;
  designadaAoAluno?: boolean;
  responsaveis?: ResponsavelPomarApi[];
}

export interface MaterialEquipamentoCompat {
  id: string;
  nome: string;
  categoria: CategoriaEquipamentoLabel;
  quantidadeTotal: number;
  quantidadeDisponivel: number;
  unidade: string;
  estado: EstadoEquipamentoLabel;
  localizacao: string;
  ultimaManutencao?: string;
  versao: number;
}

const CATEGORIA_TO_LABEL: Record<CategoriaEquipamentoPomar, CategoriaEquipamentoLabel> = {
  ferramenta: 'Ferramenta',
  insumo: 'Insumo',
  epi: 'EPI',
  irrigacao: 'Irrigação',
  colheita: 'Colheita',
};

const LABEL_TO_CATEGORIA: Record<CategoriaEquipamentoLabel, CategoriaEquipamentoPomar> = {
  Ferramenta: 'ferramenta',
  Insumo: 'insumo',
  EPI: 'epi',
  Irrigação: 'irrigacao',
  Colheita: 'colheita',
};

const ESTADO_TO_LABEL: Record<EstadoEquipamentoPomar, EstadoEquipamentoLabel> = {
  excelente: 'Excelente',
  bom: 'Bom',
  necessita_manutencao: 'Necessita Manutenção',
};

const LABEL_TO_ESTADO: Record<EstadoEquipamentoLabel, EstadoEquipamentoPomar> = {
  Excelente: 'excelente',
  Bom: 'bom',
  'Necessita Manutenção': 'necessita_manutencao',
};

export function quadraApiToLayoutCompat(quadra: QuadraPomarApi): QuadraPomarLayoutCompat {
  return {
    id: quadra.id,
    codigo: quadra.codigo,
    nome: quadra.nome,
    culturas: [...quadra.culturas],
    tipoFruteira: quadra.tipoFruteira,
    tipo: quadra.tipo,
    origemPx: { x: quadra.origemXPx, y: quadra.origemYPx },
    colunas: quadra.colunas,
    linhas: quadra.linhas,
    passoX: quadra.passoXPx,
    passoY: quadra.passoYPx,
    larguraPx: quadra.larguraPx,
    alturaPx: quadra.alturaPx,
    rotacaoGraus: quadra.rotacaoGraus,
    versao: quadra.versao,
    podeEditar: quadra.podeEditar,
    designadaAoAluno: quadra.responsaveis.length > 0,
    responsaveis: quadra.responsaveis ? [...quadra.responsaveis] : [],
  };
}

export function quadraLayoutCompatToInput(
  layout: Omit<QuadraPomarLayoutCompat, 'id' | 'podeEditar' | 'versao'> & { versao?: number }
): QuadraPomarInput {
  return {
    codigo: layout.codigo,
    nome: layout.nome,
    tipo: layout.tipo,
    tipoFruteira: layout.tipoFruteira,
    culturas: [...layout.culturas],
    origemXPx: layout.origemPx.x,
    origemYPx: layout.origemPx.y,
    colunas: layout.colunas,
    linhas: layout.linhas,
    passoXPx: layout.passoX,
    passoYPx: layout.passoY,
    larguraPx: layout.larguraPx,
    alturaPx: layout.alturaPx,
    rotacaoGraus: layout.rotacaoGraus,
    versao: layout.versao,
  };
}

export function categoriaEquipamentoToLabel(categoria: CategoriaEquipamentoPomar): CategoriaEquipamentoLabel {
  return CATEGORIA_TO_LABEL[categoria];
}

export function labelToCategoriaEquipamento(label: CategoriaEquipamentoLabel): CategoriaEquipamentoPomar {
  return LABEL_TO_CATEGORIA[label];
}

export function estadoEquipamentoToLabel(estado: EstadoEquipamentoPomar): EstadoEquipamentoLabel {
  return ESTADO_TO_LABEL[estado];
}

export function labelToEstadoEquipamento(label: EstadoEquipamentoLabel): EstadoEquipamentoPomar {
  return LABEL_TO_ESTADO[label];
}

export function isoDateToBrDate(isoDate?: string | null): string | undefined {
  if (!isoDate) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    throw new Error(`Data ISO inválida: ${isoDate}`);
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

export function brDateToIsoDate(dateStr?: string | null): string | null {
  if (!dateStr || !dateStr.trim()) return null;
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) {
    throw new Error(`Data inválida (esperado DD/MM/YYYY ou YYYY-MM-DD): ${dateStr}`);
  }
  const [, day, month, year] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    parsed.getUTCFullYear() !== Number(year) ||
    parsed.getUTCMonth() + 1 !== Number(month) ||
    parsed.getUTCDate() !== Number(day)
  ) {
    throw new Error(`Data inexistente: ${dateStr}`);
  }
  return `${year}-${month}-${day}`;
}

export function equipamentoApiToMaterialCompat(equipamento: EquipamentoPomarApi): MaterialEquipamentoCompat {
  return {
    id: equipamento.id,
    nome: equipamento.nome,
    categoria: categoriaEquipamentoToLabel(equipamento.categoria),
    quantidadeTotal: equipamento.quantidadeTotal,
    quantidadeDisponivel: equipamento.quantidadeDisponivel,
    unidade: equipamento.unidade,
    estado: estadoEquipamentoToLabel(equipamento.estado),
    localizacao: equipamento.localizacao,
    ultimaManutencao: isoDateToBrDate(equipamento.ultimaManutencao),
    versao: equipamento.versao,
  };
}

export function materialCompatToEquipamentoInput(
  material: Omit<MaterialEquipamentoCompat, 'id' | 'versao'> & { versao?: number }
): EquipamentoPomarInput {
  return {
    nome: material.nome,
    categoria: labelToCategoriaEquipamento(material.categoria),
    quantidadeTotal: material.quantidadeTotal,
    quantidadeDisponivel: material.quantidadeDisponivel,
    unidade: material.unidade,
    estado: labelToEstadoEquipamento(material.estado),
    localizacao: material.localizacao,
    ultimaManutencao: brDateToIsoDate(material.ultimaManutencao),
    versao: material.versao,
  };
}
