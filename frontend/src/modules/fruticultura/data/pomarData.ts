/**
 * Tipos e utilitários geométricos do Pomar (UEP Fruticultura).
 *
 * Os dados persistidos das quadras vêm exclusivamente do backend via `fruticulturaService`.
 * Este módulo mantém apenas os tipos de layout, paleta de cores e funções puras de conversão
 * entre coordenadas da planta baixa (px, referência 905x745) e o mundo 3D (`PX_PARA_METRO`).
 */

export type TipoQuadra = 'fruteira' | 'videira' | 'equipamento';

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

export interface QuadraPomar {
  id: string;
  codigo: string;
  nome: string;
  /** Culturas plantadas na quadra (rótulo exibido no mapa) */
  culturas: string[];
  tipoFruteira: TipoFruteira;
  tipo: TipoQuadra;
  /** Origem (canto superior esquerdo da 1ª planta) em pixels da planta baixa */
  origemPx: { x: number; y: number };
  colunas: number;
  linhas: number;
  /** Passo entre plantas (px) */
  passoX: number;
  passoY: number;
  /** Tamanho de cada planta/parcela (px) */
  larguraPx: number;
  alturaPx: number;
  /** Rotação em graus (sentido horário na tela) */
  rotacaoGraus: number;
}

/** Escala da planta baixa: 1px da imagem = 0,16 unidades do mapa 3D (~ 0,16 m). */
export const PX_PARA_METRO = 0.16;
export const IMAGEM_LARGURA_PX = 905;
export const IMAGEM_ALTURA_PX = 745;

export const CORES_FRUTEIRAS: Record<TipoFruteira, { copa: string; tronco: string; label: string }> = {
  goiaba: { copa: '#386641', tronco: '#6d4c41', label: '#2d6a4f' },
  banana: { copa: '#588157', tronco: '#7f5539', label: '#3a5a40' },
  manga: { copa: '#2d6a4f', tronco: '#5d4037', label: '#1b4332' },
  coco: { copa: '#40916c', tronco: '#8d6e63', label: '#2d6a4f' },
  uva: { copa: '#52796f', tronco: '#5d4037', label: '#354f52' },
  citros: { copa: '#606c38', tronco: '#6d4c41', label: '#283618' },
  graviola: { copa: '#4f772d', tronco: '#5d4037', label: '#31572c' },
  pitaya: { copa: '#6b9080', tronco: '#78909c', label: '#4f772d' },
  equipamento: { copa: '#90a4ae', tronco: '#607d8b', label: '#546e7a' },
};

/** Quantidade de plantas (parcelas) da quadra. Infraestrutura não possui plantas. */
export function totalPlantas(q: QuadraPomar): number {
  return q.tipo === 'equipamento' ? 0 : q.colunas * q.linhas;
}

export function isQuadraEquipamento(q: Pick<QuadraPomar, 'tipo'>): boolean {
  return q.tipo === 'equipamento';
}

export interface Ponto2D {
  x: number;
  z: number;
}

/** Converte um ponto em px da planta baixa para o mundo 3D (centralizado na imagem). */
export function pxParaMundo(px: number, py: number): Ponto2D {
  return {
    x: (px - IMAGEM_LARGURA_PX / 2) * PX_PARA_METRO,
    z: (py - IMAGEM_ALTURA_PX / 2) * PX_PARA_METRO,
  };
}

export interface GeometriaQuadra {
  /** Centro da quadra no mundo 3D */
  centro: Ponto2D;
  /** Dimensões da quadra no mundo 3D (largura em X local, profundidade em Z local) */
  largura: number;
  profundidade: number;
  /** Rotação em Y (three.js), em radianos */
  rotacaoY: number;
  /** Posição de cada planta no referencial local da quadra (centro da quadra = 0,0) */
  plantas: Array<{ x: number; z: number; w: number; d: number }>;
}

/** Calcula a geometria 3D de uma quadra a partir dos parâmetros em pixels. */
export function calcularGeometriaQuadra(q: QuadraPomar): GeometriaQuadra {
  const larguraPx = (q.colunas - 1) * q.passoX + q.larguraPx;
  const alturaPx = (q.linhas - 1) * q.passoY + q.alturaPx;
  const theta = (q.rotacaoGraus * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);

  // O canto superior esquerdo é a âncora; o centro da quadra gira em torno dele.
  const cxLocal = larguraPx / 2;
  const cyLocal = alturaPx / 2;
  const centroPx = {
    x: q.origemPx.x + cxLocal * cos - cyLocal * sin,
    y: q.origemPx.y + cxLocal * sin + cyLocal * cos,
  };

  const plantas: GeometriaQuadra['plantas'] = [];
  for (let r = 0; r < q.linhas; r++) {
    for (let c = 0; c < q.colunas; c++) {
      plantas.push({
        x: (c * q.passoX + q.larguraPx / 2 - cxLocal) * PX_PARA_METRO,
        z: (r * q.passoY + q.alturaPx / 2 - cyLocal) * PX_PARA_METRO,
        w: q.larguraPx * PX_PARA_METRO,
        d: q.alturaPx * PX_PARA_METRO,
      });
    }
  }

  return {
    centro: pxParaMundo(centroPx.x, centroPx.y),
    largura: larguraPx * PX_PARA_METRO,
    profundidade: alturaPx * PX_PARA_METRO,
    // Rotação horária na tela (y para baixo) equivale a -theta em three.js
    rotacaoY: -theta,
    plantas,
  };
}
