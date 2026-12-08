import {
  CanteiroData,
  StatusCultura,
  TipoSetor,
} from '../modules/olericultura/data/horticulturaData';
import {
  AlunoResumo,
  AtualizarCanteiroApi,
  AtualizarTerrenoUepApi,
  CanteiroDetalheApi,
  CanteiroResumoApi,
  CriarCanteiroApi,
  FichaCampoApi,
  TerrenoUepApi,
  TipoCanteiroApi,
  TipoFormatoTerrenoApi,
  canteiroService,
} from './canteiroService';

const LEGACY_STORAGE_KEYS = [
  'terrarium_canteiros_layout_v1',
  'terrarium_terreno_dimensoes_v1',
] as const;

export interface Ponto2D {
  x: number;
  z: number;
}

export type TipoFormatoTerreno = 'real_uep' | 'retangular' | 'personalizado';

export interface DimensoesTerreno {
  uep?: string;
  largura: number; // Largura real em metros (eixo X)
  comprimento: number; // Comprimento real em metros (eixo Z)
  origemX?: number;
  origemZ?: number;
  nomeArea?: string;
  espacamentoGrade?: number;
  tipoFormato?: TipoFormatoTerreno;
  areaTotalM2?: number;
  versao: number;
  atualizadoEm?: string | null;
  vertices?: Ponto2D[];
}

export const TERRENO_ORIGEM_X = -14.5;
export const TERRENO_ORIGEM_Z = -19.0;

export const DIMENSOES_TERRENO_PADRAO: DimensoesTerreno = {
  uep: 'olericultura',
  largura: 32,
  comprimento: 60,
  origemX: TERRENO_ORIGEM_X,
  origemZ: TERRENO_ORIGEM_Z,
  nomeArea: 'UEP Vegetais - Olericultura & Plantas Medicinais',
  espacamentoGrade: 0.5,
  tipoFormato: 'retangular',
  areaTotalM2: 1920,
  versao: 0,
};

export interface NovoCanteiroInput {
  codigo: string;
  nome: string;
  setor?: string | null;
  tipo?: TipoSetor;
  posicao: {
    x: number;
    z: number;
    largura: number;
    comprimento: number;
    rotacao?: number;
  };
}

export interface AtualizarCanteiroInput {
  codigo: string;
  nome: string;
  setor?: string | null;
  tipo: TipoSetor;
  posicao: {
    x: number;
    z: number;
    largura: number;
    comprimento: number;
    rotacao?: number;
  };
  versao: number;
}

export interface AtualizarTerrenoInput {
  nomeArea: string;
  largura: number;
  comprimento: number;
  espacamentoGrade?: number;
  tipoFormato?: TipoFormatoTerreno;
  versao: number;
}

export interface CanteiroDetalheCarregado {
  canteiro: CanteiroData;
  ficha: FichaCampoApi | null;
  responsaveis: AlunoResumo[];
  podeEditar: boolean;
}

const INFRA_SETORES: ReadonlySet<TipoSetor> = new Set([
  'composteira',
  'agua',
  'minhocario',
  'recepcao',
]);

export function isTipoInfraestrutura(tipo?: TipoSetor | string | null): boolean {
  if (!tipo) return false;
  return INFRA_SETORES.has(tipo.toLowerCase() as TipoSetor);
}

export function normalizarRotacaoRad(rotacao?: number | null): number {
  if (rotacao === undefined || rotacao === null || Number.isNaN(rotacao)) {
    return 0;
  }
  const doisPi = Math.PI * 2;
  let normalizado = rotacao % doisPi;
  if (normalizado < 0) {
    normalizado += doisPi;
  }
  const arredondado = Number(normalizado.toFixed(4));
  // Mantem estritamente dentro do limite [-6.2832, 6.2832] exigido pelo backend
  if (arredondado >= 6.2832) {
    return 0;
  }
  return arredondado;
}

export function tipoSetorParaApi(tipo?: TipoSetor): TipoCanteiroApi {
  switch (tipo) {
    case 'medicinal':
      return 'MEDICINAL';
    case 'composteira':
      return 'COMPOSTEIRA';
    case 'agua':
      return 'AGUA';
    case 'minhocario':
      return 'MINHOCARIO';
    case 'recepcao':
      return 'RECEPCAO';
    case 'hortalica':
    default:
      return 'HORTALICA';
  }
}

export function tipoApiParaSetor(tipo?: TipoCanteiroApi | string | null): TipoSetor {
  const limpo = (tipo || 'HORTALICA').toLowerCase();
  if (
    limpo === 'hortalica' ||
    limpo === 'medicinal' ||
    limpo === 'composteira' ||
    limpo === 'agua' ||
    limpo === 'minhocario' ||
    limpo === 'recepcao'
  ) {
    return limpo;
  }
  return 'hortalica';
}

export function tipoFormatoParaApi(tipo?: TipoFormatoTerreno): TipoFormatoTerrenoApi {
  switch (tipo) {
    case 'real_uep':
      return 'REAL_UEP';
    case 'personalizado':
      return 'PERSONALIZADO';
    case 'retangular':
    default:
      return 'RETANGULAR';
  }
}

export function tipoFormatoApiParaLocal(tipo?: TipoFormatoTerrenoApi | string | null): TipoFormatoTerreno {
  const limpo = (tipo || 'RETANGULAR').toLowerCase();
  if (limpo === 'real_uep' || limpo === 'retangular' || limpo === 'personalizado') {
    return limpo;
  }
  return 'retangular';
}

function mapStatusCiclo(statusCiclo?: string | null, tipo?: TipoSetor): {
  status: StatusCultura;
  statusLabel: string;
  statusColor: string;
} {
  if (isTipoInfraestrutura(tipo)) {
    return { status: 'em_crescimento', statusLabel: 'Operacional', statusColor: '#64748b' };
  }
  const limpo = (statusCiclo || '').trim().toLowerCase();
  if (limpo.includes('pronto')) {
    return { status: 'pronto_colheita', statusLabel: 'Pronto p/ Colheita', statusColor: '#16a34a' };
  }
  if (limpo.includes('crescimento')) {
    return { status: 'em_crescimento', statusLabel: 'Em Crescimento', statusColor: '#0284c7' };
  }
  if (limpo.includes('preparo')) {
    return { status: 'preparacao', statusLabel: 'Em Preparo', statusColor: '#d97706' };
  }
  return { status: 'preparacao', statusLabel: statusCiclo?.trim() || 'Vazio', statusColor: '#64748b' };
}

export function mapCanteiroResumoToData(dto: CanteiroResumoApi): CanteiroData {
  const tipo = tipoApiParaSetor(dto.tipo);
  const statusInfo = mapStatusCiclo(dto.statusCiclo, tipo);
  const responsaveis = Array.isArray(dto.responsaveis) ? dto.responsaveis : [];
  const largura = Number(dto.posicao?.largura ?? 5.2);
  const comprimento = Number(dto.posicao?.comprimento ?? 1.6);
  const areaCalculada = Number((largura * comprimento).toFixed(2));

  return {
    id: dto.id,
    codigo: dto.codigo,
    nome: dto.nome,
    setor: dto.setor || (isTipoInfraestrutura(tipo) ? 'Apoio UEP' : 'Sem setor'),
    tipo,
    cultura: dto.cultura?.trim() || (isTipoInfraestrutura(tipo) ? dto.nome : 'Vazio'),
    variedade: '',
    status: statusInfo.status,
    statusLabel: statusInfo.statusLabel,
    statusColor: statusInfo.statusColor,
    dataPlantio: dto.dataPlantio || '',
    diasPlantio: dto.diasPlantio ?? 0,
    diasPrevistosColheita: dto.cicloDias ?? 0,
    umidadeSolo: 0,
    temperaturaSolo: '—',
    phSolo: 0,
    areaM2: Number(dto.areaM2 ?? areaCalculada),
    irrigacao: '',
    adubacao: '',
    turmaResponsavel: dto.turma || '',
    professorResponsavel: '',
    estudanteLider: responsaveis.map((r) => r.nome).join(', '),
    observacoes: '',
    tarefasPendentes: [],
    versao: dto.versao,
    atualizadoEm: dto.atualizadoEm,
    ativo: dto.ativo,
    responsaveis,
    posicao: {
      x: Number(dto.posicao?.x ?? 0),
      z: Number(dto.posicao?.z ?? 0),
      largura,
      comprimento,
      rotacao: Number(dto.posicao?.rotacao ?? 0),
    },
  };
}

export function mapCanteiroDetalheToData(dto: CanteiroDetalheApi): CanteiroDetalheCarregado {
  const tipo = tipoApiParaSetor(dto.tipo);
  const ficha = dto.ficha ?? null;
  const cultura = ficha?.cultura?.trim() || (isTipoInfraestrutura(tipo) ? dto.nome : 'Vazio');
  const statusInfo = mapStatusCiclo(cultura === 'Vazio' ? 'Vazio' : 'Em Crescimento', tipo);
  const responsaveis = Array.isArray(dto.responsaveis) ? dto.responsaveis : [];
  const largura = Number(dto.posicao?.largura ?? 5.2);
  const comprimento = Number(dto.posicao?.comprimento ?? 1.6);

  const canteiro: CanteiroData = {
    id: dto.id,
    codigo: dto.codigo,
    nome: dto.nome,
    setor: dto.setor || (isTipoInfraestrutura(tipo) ? 'Apoio UEP' : 'Sem setor'),
    tipo,
    cultura,
    variedade: ficha?.variedade || '',
    status: statusInfo.status,
    statusLabel: statusInfo.statusLabel,
    statusColor: statusInfo.statusColor,
    dataPlantio: ficha?.dataPlantio || '',
    diasPlantio: 0,
    diasPrevistosColheita: 0,
    umidadeSolo: 0,
    temperaturaSolo: '—',
    phSolo: 0,
    areaM2: Number(dto.areaM2 ?? Number((largura * comprimento).toFixed(2))),
    irrigacao: '',
    adubacao: ficha?.adubacao || '',
    turmaResponsavel: ficha?.turma || '',
    professorResponsavel: '',
    estudanteLider: responsaveis.map((r) => r.nome).join(', '),
    observacoes: ficha?.obs || '',
    tarefasPendentes: [],
    versao: dto.versao,
    atualizadoEm: dto.atualizadoEm,
    ativo: dto.ativo,
    podeEditar: dto.podeEditar,
    responsaveis,
    posicao: {
      x: Number(dto.posicao?.x ?? 0),
      z: Number(dto.posicao?.z ?? 0),
      largura,
      comprimento,
      rotacao: Number(dto.posicao?.rotacao ?? 0),
    },
  };

  return {
    canteiro,
    ficha,
    responsaveis,
    podeEditar: dto.podeEditar,
  };
}

export function mapTerrenoApiToDimensoes(dto: TerrenoUepApi): DimensoesTerreno {
  return {
    uep: dto.uep,
    nomeArea: dto.nomeArea,
    largura: Number(dto.largura),
    comprimento: Number(dto.comprimento),
    origemX: Number(dto.origemX ?? TERRENO_ORIGEM_X),
    origemZ: Number(dto.origemZ ?? TERRENO_ORIGEM_Z),
    espacamentoGrade: Number(dto.espacamentoGrade ?? 0.5),
    tipoFormato: tipoFormatoApiParaLocal(dto.tipoFormato),
    areaTotalM2: Number(dto.areaTotalM2),
    versao: dto.versao,
    atualizadoEm: dto.atualizadoEm,
  };
}

/**
 * Calcula os vertices poligonais do terreno a partir das dimensoes e origem vindas da API.
 */
export function calcularVerticesTerreno(dimensoes: DimensoesTerreno): Ponto2D[] {
  const {
    largura,
    comprimento,
    origemX = TERRENO_ORIGEM_X,
    origemZ = TERRENO_ORIGEM_Z,
    tipoFormato = 'retangular',
    vertices,
  } = dimensoes;

  if (tipoFormato === 'personalizado' && Array.isArray(vertices) && vertices.length >= 3) {
    return vertices;
  }

  return [
    { x: Number(origemX.toFixed(2)), z: Number(origemZ.toFixed(2)) },
    { x: Number((origemX + largura).toFixed(2)), z: Number(origemZ.toFixed(2)) },
    { x: Number((origemX + largura).toFixed(2)), z: Number((origemZ + comprimento).toFixed(2)) },
    { x: Number(origemX.toFixed(2)), z: Number((origemZ + comprimento).toFixed(2)) },
  ];
}

export function gerarProximoCodigoDisponivel(
  codigoBase: string,
  existentes: ReadonlyArray<{ codigo: string }>,
): string {
  const usados = new Set(existentes.map((c) => c.codigo.trim().toUpperCase()));
  const match = codigoBase.trim().toUpperCase().match(/^([A-Z]+)-?(\d+)$/);

  if (match) {
    const prefix = match[1];
    let num = parseInt(match[2], 10) + 1;
    let candidato = `${prefix}${num.toString().padStart(2, '0')}`;
    while (usados.has(candidato)) {
      num += 1;
      candidato = `${prefix}${num.toString().padStart(2, '0')}`;
    }
    return candidato;
  }

  let sufixo = 1;
  let candidato = `${codigoBase.trim().toUpperCase()}-${sufixo}`;
  while (usados.has(candidato)) {
    sufixo += 1;
    candidato = `${codigoBase.trim().toUpperCase()}-${sufixo}`;
  }
  return candidato;
}

export function limparCacheLegadoLayout(): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  for (const key of LEGACY_STORAGE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignora restricoes de storage do navegador
    }
  }
}

class CanteiroLayoutService {
  /**
   * Lista todos os canteiros ativos persistidos no PostgreSQL via GET /api/canteiros.
   */
  public async listarCanteiros(): Promise<CanteiroData[]> {
    limparCacheLegadoLayout();
    const resposta = await canteiroService.listarCanteiros();
    return resposta.map(mapCanteiroResumoToData);
  }

  /**
   * Busca detalhes completos de um canteiro ativo via GET /api/canteiros/{id}.
   */
  public async buscarCanteiroPorId(id: string): Promise<CanteiroDetalheCarregado> {
    const resposta = await canteiroService.buscarCanteiro(id);
    return mapCanteiroDetalheToData(resposta);
  }

  /**
   * Cria um novo canteiro de cultivo no PostgreSQL via POST /api/canteiros.
   */
  public async adicionarCanteiro(input: NovoCanteiroInput): Promise<CanteiroData> {
    const payload: CriarCanteiroApi = {
      codigo: input.codigo.trim().toUpperCase(),
      nome: input.nome.trim() || `Canteiro ${input.codigo.trim().toUpperCase()}`,
      tipo: tipoSetorParaApi(input.tipo || 'hortalica'),
      setor: input.setor?.trim() || null,
      posicao: {
        x: Number(Number(input.posicao.x).toFixed(2)),
        z: Number(Number(input.posicao.z).toFixed(2)),
        largura: Number(Number(input.posicao.largura).toFixed(2)),
        comprimento: Number(Number(input.posicao.comprimento).toFixed(2)),
        rotacao: normalizarRotacaoRad(input.posicao.rotacao),
      },
    };
    const criado = await canteiroService.criarCanteiro(payload);
    return mapCanteiroResumoToData(criado);
  }

  /**
   * Atualiza metadados e geometria de um canteiro com controle otimista de versao via PUT /api/canteiros/{id}.
   */
  public async atualizarCanteiro(id: string, input: AtualizarCanteiroInput): Promise<CanteiroData> {
    const payload: AtualizarCanteiroApi = {
      codigo: input.codigo.trim().toUpperCase(),
      nome: input.nome.trim() || `Canteiro ${input.codigo.trim().toUpperCase()}`,
      tipo: tipoSetorParaApi(input.tipo),
      setor: input.setor?.trim() || null,
      posicao: {
        x: Number(Number(input.posicao.x).toFixed(2)),
        z: Number(Number(input.posicao.z).toFixed(2)),
        largura: Number(Number(input.posicao.largura).toFixed(2)),
        comprimento: Number(Number(input.posicao.comprimento).toFixed(2)),
        rotacao: normalizarRotacaoRad(input.posicao.rotacao),
      },
      versao: input.versao,
    };
    const atualizado = await canteiroService.atualizarCanteiro(id, payload);
    return mapCanteiroResumoToData(atualizado);
  }

  /**
   * Desativa logicamente um canteiro preservando fichas, historico e responsaveis via DELETE /api/canteiros/{id}?versao=N.
   */
  public async removerCanteiro(id: string, versao: number): Promise<void> {
    await canteiroService.desativarCanteiro(id, versao);
  }

  /**
   * Duplica um canteiro existente criando um novo registro no PostgreSQL com codigo unico e deslocamento espacial.
   */
  public async duplicarCanteiro(
    origem: CanteiroData,
    existentes: ReadonlyArray<CanteiroData>,
    deslocamento = { dx: 2.8, dz: 0 },
  ): Promise<CanteiroData> {
    if (isTipoInfraestrutura(origem.tipo)) {
      throw new Error('Setores de infraestrutura não podem ser duplicados.');
    }
    const proximoCodigo = gerarProximoCodigoDisponivel(origem.codigo, existentes);
    return this.adicionarCanteiro({
      codigo: proximoCodigo,
      nome: `Canteiro ${proximoCodigo}`,
      setor: origem.setor,
      tipo: origem.tipo,
      posicao: {
        x: Number((origem.posicao.x + deslocamento.dx).toFixed(2)),
        z: Number((origem.posicao.z + deslocamento.dz).toFixed(2)),
        largura: origem.posicao.largura,
        comprimento: origem.posicao.comprimento,
        rotacao: origem.posicao.rotacao ?? 0,
      },
    });
  }

  /**
   * Consulta as dimensoes reais do terreno da UEP Olericultura via GET /api/olericultura/terreno.
   */
  public async obterDimensoesTerreno(): Promise<DimensoesTerreno> {
    limparCacheLegadoLayout();
    const terreno = await canteiroService.getTerrenoOlericultura();
    return mapTerrenoApiToDimensoes(terreno);
  }

  /**
   * Atualiza as dimensoes reais do terreno com controle otimista de versao via PUT /api/olericultura/terreno.
   */
  public async atualizarDimensoesTerreno(input: AtualizarTerrenoInput): Promise<DimensoesTerreno> {
    const payload: AtualizarTerrenoUepApi = {
      nomeArea: input.nomeArea.trim(),
      largura: Number(Number(input.largura).toFixed(2)),
      comprimento: Number(Number(input.comprimento).toFixed(2)),
      espacamentoGrade:
        input.espacamentoGrade !== undefined
          ? Number(Number(input.espacamentoGrade).toFixed(2))
          : undefined,
      tipoFormato:
        input.tipoFormato !== undefined ? tipoFormatoParaApi(input.tipoFormato) : undefined,
      versao: input.versao,
    };
    const atualizado = await canteiroService.atualizarTerrenoOlericultura(payload);
    return mapTerrenoApiToDimensoes(atualizado);
  }
}

export const canteiroLayoutService = new CanteiroLayoutService();
