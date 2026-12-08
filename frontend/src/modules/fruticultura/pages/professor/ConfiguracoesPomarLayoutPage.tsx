import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Menu,
  Plus,
  Trash2,
  Compass,
  Layers,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  X,
  Move,
  RefreshCw,
  TreeDeciduous,
  List,
  Edit2,
  RotateCw,
  Copy,
  Search,
  Users,
  MapPin,
  Settings,
  Save,
  Undo2,
  Ruler,
} from 'lucide-react';
import { Button } from '../../../../components/Button';
import {
  TipoFruteira,
  CORES_FRUTEIRAS,
  totalPlantas,
  isQuadraEquipamento,
  IMAGEM_LARGURA_PX,
  IMAGEM_ALTURA_PX,
  PX_PARA_METRO,
} from '../../data/pomarData';
import {
  fruticulturaService,
  FruticulturaConflictError,
  quadraApiToLayoutCompat,
  quadraLayoutCompatToInput,
} from '../../../../services/fruticulturaService';
import {
  QuadraPomarLayoutCompat,
  TerrenoPomarApi,
  TipoQuadraPomar,
} from '../../../../types/fruticultura';
import { ApiError } from '../../../../services/apiClient';
import { PomarMenu } from '../../components/PomarMenu';

const DRAFT_ID_PREFIX = 'draft-quadra-';
const TERRENO_PAD_ORIGEM_PX = 36;

const TERRENO_PADRAO_FRUTICULTURA: TerrenoPomarApi = {
  uep: 'fruticultura',
  nomeArea: 'UEP Fruticultura - Pomar Experimental',
  largura: 160,
  comprimento: 135,
  origemX: 0,
  origemZ: 0,
  espacamentoGrade: 1,
  tipoFormato: 'RETANGULAR',
  areaTotalM2: 21600,
  versao: 0,
};

const TIPOS_FRUTEIRAS_OPCOES: Array<{ id: TipoFruteira; label: string }> = [
  { id: 'goiaba', label: 'Goiaba' },
  { id: 'banana', label: 'Banana' },
  { id: 'manga', label: 'Manga' },
  { id: 'coco', label: 'Coco' },
  { id: 'uva', label: 'Uva (Videira/Latada)' },
  { id: 'citros', label: 'Citros (Laranja, Limão, Caju)' },
  { id: 'graviola', label: 'Graviola e Pinha' },
  { id: 'pitaya', label: 'Pitaya' },
  { id: 'equipamento', label: 'Sala de Equipamento / Infraestrutura' },
];

const TIPO_QUADRA_LABEL: Record<TipoQuadraPomar, string> = {
  fruteira: 'Fruteira',
  videira: 'Videira / Latada',
  equipamento: 'Infraestrutura',
};

interface PageErrorState {
  status?: number;
  message: string;
}

interface ActionAlertState {
  message: string;
  isVersionConflict?: boolean;
}

function isDraftId(id: string): boolean {
  return id.startsWith(DRAFT_ID_PREFIX);
}

function resolverTipoQuadra(tipoFruteira: TipoFruteira): TipoQuadraPomar {
  if (tipoFruteira === 'equipamento') return 'equipamento';
  if (tipoFruteira === 'uva') return 'videira';
  return 'fruteira';
}

function gerarCodigoDuplicado(codigoBase: string, existentes: QuadraPomarLayoutCompat[]): string {
  const usados = new Set(existentes.map((q) => q.codigo.trim().toUpperCase()));
  const limpo = codigoBase.trim().toUpperCase().replace(/\d+$/, '') || 'Q';
  for (let i = 2; i < 999; i++) {
    const candidato = `${limpo}${i}`.slice(0, 32);
    if (!usados.has(candidato)) return candidato;
  }
  return `Q${Date.now().toString().slice(-4)}`;
}

function quadraModificada(a: QuadraPomarLayoutCompat, b: QuadraPomarLayoutCompat): boolean {
  return (
    a.codigo !== b.codigo ||
    a.nome !== b.nome ||
    a.tipo !== b.tipo ||
    a.tipoFruteira !== b.tipoFruteira ||
    a.origemPx.x !== b.origemPx.x ||
    a.origemPx.y !== b.origemPx.y ||
    a.colunas !== b.colunas ||
    a.linhas !== b.linhas ||
    a.passoX !== b.passoX ||
    a.passoY !== b.passoY ||
    a.larguraPx !== b.larguraPx ||
    a.alturaPx !== b.alturaPx ||
    a.rotacaoGraus !== b.rotacaoGraus ||
    a.culturas.length !== b.culturas.length ||
    a.culturas.some((c, i) => c !== b.culturas[i])
  );
}

function terrenoFoiModificado(a: TerrenoPomarApi | null, b: TerrenoPomarApi | null): boolean {
  if (!a || !b) return false;
  return (
    a.largura !== b.largura ||
    a.comprimento !== b.comprimento ||
    (a.nomeArea || '') !== (b.nomeArea || '')
  );
}

function calcularLimitesQuadra(q: QuadraPomarLayoutCompat): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  const w = Math.max(q.larguraPx, (q.colunas - 1) * q.passoX + q.larguraPx);
  const h = Math.max(q.alturaPx, (q.linhas - 1) * q.passoY + q.alturaPx);
  const rad = (q.rotacaoGraus * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cantos = [
    { x: -8, y: -8 },
    { x: w + 8, y: -8 },
    { x: w + 8, y: h + 8 },
    { x: -8, y: h + 8 },
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of cantos) {
    const rx = q.origemPx.x + pt.x * cos - pt.y * sin;
    const ry = q.origemPx.y + pt.x * sin + pt.y * cos;
    if (rx < minX) minX = rx;
    if (rx > maxX) maxX = rx;
    if (ry < minY) minY = ry;
    if (ry > maxY) maxY = ry;
  }
  return { minX, maxX, minY, maxY };
}

function validarFormularioQuadra(params: {
  codigo: string;
  nome: string;
  culturasTexto: string;
  colunasTexto: string;
  linhasTexto: string;
  passoXTexto: string;
  passoYTexto: string;
  rotacaoTexto: string;
}):
  | {
      ok: true;
      codigo: string;
      nome: string;
      culturas: string[];
      colunas: number;
      linhas: number;
      passoX: number;
      passoY: number;
      rotacaoGraus: number;
    }
  | { ok: false; erro: string } {
  const codigo = params.codigo.trim().toUpperCase();
  const nome = params.nome.trim();
  if (!codigo || !nome) {
    return { ok: false, erro: 'Código e Nome são obrigatórios.' };
  }
  if (codigo.length > 32) {
    return { ok: false, erro: 'O código da quadra deve ter no máximo 32 caracteres.' };
  }
  if (nome.length > 120) {
    return { ok: false, erro: 'O nome da quadra deve ter no máximo 120 caracteres.' };
  }

  const culturas = params.culturasTexto
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  if (culturas.length === 0) {
    return { ok: false, erro: 'Informe ao menos uma cultura plantada.' };
  }

  const colunas = Number(params.colunasTexto);
  const linhas = Number(params.linhasTexto);
  if (!Number.isInteger(colunas) || colunas < 1 || colunas > 200) {
    return { ok: false, erro: 'Colunas deve ser um número inteiro entre 1 e 200.' };
  }
  if (!Number.isInteger(linhas) || linhas < 1 || linhas > 200) {
    return { ok: false, erro: 'Linhas deve ser um número inteiro entre 1 e 200.' };
  }

  const passoX = Number(params.passoXTexto);
  const passoY = Number(params.passoYTexto);
  if (!Number.isFinite(passoX)) {
    return { ok: false, erro: 'Informe um valor numérico válido para Passo X.' };
  }
  if (!Number.isFinite(passoY)) {
    return { ok: false, erro: 'Informe um valor numérico válido para Passo Y.' };
  }
  if (colunas === 1 && passoX < 0) {
    return { ok: false, erro: 'Passo X não pode ser negativo.' };
  }
  if (colunas > 1 && passoX <= 0) {
    return { ok: false, erro: 'Passo X deve ser maior que zero quando houver mais de 1 coluna.' };
  }
  if (linhas === 1 && passoY < 0) {
    return { ok: false, erro: 'Passo Y não pode ser negativo.' };
  }
  if (linhas > 1 && passoY <= 0) {
    return { ok: false, erro: 'Passo Y deve ser maior que zero quando houver mais de 1 linha.' };
  }

  const rotacaoGraus = Number(params.rotacaoTexto);
  if (!Number.isFinite(rotacaoGraus) || rotacaoGraus < -360 || rotacaoGraus > 360) {
    return { ok: false, erro: 'A rotação deve estar entre -360 e 360 graus.' };
  }

  return {
    ok: true,
    codigo,
    nome,
    culturas,
    colunas,
    linhas,
    passoX,
    passoY,
    rotacaoGraus,
  };
}

export const ConfiguracoesPomarLayoutPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const requestIdRef = useRef(0);
  const handledSearchParamsRef = useRef<string | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftCounterRef = useRef(1);

  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Estado persistido (snapshot salvo) vs estado em edição (rascunho)
  const [quadrasServidor, setQuadrasServidor] = useState<QuadraPomarLayoutCompat[]>([]);
  const [quadras, setQuadras] = useState<QuadraPomarLayoutCompat[]>([]);
  const [terrenoServidor, setTerrenoServidor] = useState<TerrenoPomarApi | null>(null);
  const [terreno, setTerreno] = useState<TerrenoPomarApi | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<PageErrorState | null>(null);
  const [actionAlert, setActionAlert] = useState<ActionAlertState | null>(null);

  const [modoVisualizacao, setModoVisualizacao] = useState<'mapa2d' | 'tabela'>('mapa2d');
  const [busca, setBusca] = useState('');
  const [quadraSelecionadaId, setQuadraSelecionadaId] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Modais
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [modalNovaQuadra, setModalNovaQuadra] = useState(false);
  const [modalTerrenoAberto, setModalTerrenoAberto] = useState(false);
  const [quadraParaExcluir, setQuadraParaExcluir] = useState<QuadraPomarLayoutCompat | null>(null);

  // Drag & drop no SVG interativo
  const svgRef = useRef<SVGSVGElement>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dragStartRef = useRef<{ id: string; origemPx: { x: number; y: number } } | null>(null);

  // Formulário de Edição / Criação de Quadra
  const [formCodigo, setFormCodigo] = useState('');
  const [formNome, setFormNome] = useState('');
  const [formCulturas, setFormCulturas] = useState('');
  const [formTipo, setFormTipo] = useState<TipoFruteira>('banana');
  const [formColunas, setFormColunas] = useState('10');
  const [formLinhas, setFormLinhas] = useState('4');
  const [formPassoX, setFormPassoX] = useState('25');
  const [formPassoY, setFormPassoY] = useState('25');
  const [formRotacao, setFormRotacao] = useState('0');
  const [erroForm, setErroForm] = useState<string | null>(null);

  // Formulário de Edição do Terreno
  const [formTerrenoNome, setFormTerrenoNome] = useState('');
  const [formTerrenoLargura, setFormTerrenoLargura] = useState('160');
  const [formTerrenoComprimento, setFormTerrenoComprimento] = useState('135');
  const [erroTerreno, setErroTerreno] = useState<string | null>(null);

  const exibirSucesso = useCallback((texto: string) => {
    setMensagemSucesso(texto);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setMensagemSucesso(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      requestIdRef.current++;
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const carregarDados = useCallback(
    async (opcoes?: { mostrarFeedback?: boolean }) => {
      const reqId = ++requestIdRef.current;
      setIsLoading(true);
      setPageError(null);
      setActionAlert(null);

      try {
        const [respostaQuadras, respostaTerreno] = await Promise.all([
          fruticulturaService.listarQuadras(),
          fruticulturaService.obterTerreno().catch((err: unknown) => {
            if (err instanceof ApiError && err.status === 403) {
              throw err;
            }
            return TERRENO_PADRAO_FRUTICULTURA;
          }),
        ]);
        if (reqId !== requestIdRef.current) return;

        const mapeadas = respostaQuadras.map(quadraApiToLayoutCompat);
        setQuadrasServidor(mapeadas);
        setQuadras(mapeadas);
        setTerrenoServidor(respostaTerreno);
        setTerreno(respostaTerreno);
        setQuadraSelecionadaId((atual) => {
          if (atual && mapeadas.some((q) => q.id === atual)) return atual;
          return mapeadas[0]?.id ?? null;
        });
        if (opcoes?.mostrarFeedback) {
          exibirSucesso('Layout atual recarregado com sucesso.');
        }
      } catch (err: unknown) {
        if (reqId !== requestIdRef.current) return;

        setQuadrasServidor([]);
        setQuadras([]);
        setTerrenoServidor(null);
        setTerreno(null);
        setQuadraSelecionadaId(null);

        if (err instanceof ApiError && err.status === 403) {
          setPageError({
            status: 403,
            message:
              err.message ||
              'Você não possui permissão para configurar o layout da UEP Fruticultura.',
          });
        } else {
          setPageError({
            status: err instanceof ApiError ? err.status : undefined,
            message:
              err instanceof Error
                ? err.message
                : 'Não foi possível carregar as quadras do pomar.',
          });
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [exibirSucesso]
  );

  useEffect(() => {
    void carregarDados();
  }, [carregarDados]);

  // Diff entre o estado salvo e o rascunho atual
  const alteracoesPendentes = useMemo(() => {
    const mapaServidor = new Map(quadrasServidor.map((q) => [q.id, q]));
    const idsAtuais = new Set(quadras.map((q) => q.id));

    const paraExcluir = quadrasServidor.filter((q) => !idsAtuais.has(q.id));
    const paraCriar = quadras.filter((q) => isDraftId(q.id));
    const paraAtualizar = quadras.filter((q) => {
      if (isDraftId(q.id)) return false;
      const orig = mapaServidor.get(q.id);
      return orig ? quadraModificada(q, orig) : false;
    });
    const terrenoModificado = terrenoFoiModificado(terreno, terrenoServidor);

    return {
      paraExcluir,
      paraCriar,
      paraAtualizar,
      terrenoModificado,
      total:
        paraExcluir.length +
        paraCriar.length +
        paraAtualizar.length +
        (terrenoModificado ? 1 : 0),
    };
  }, [quadras, quadrasServidor, terreno, terrenoServidor]);

  const temAlteracoesPendentes = alteracoesPendentes.total > 0;

  // Aviso ao sair da página com alterações não salvas
  useEffect(() => {
    if (!temAlteracoesPendentes) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [temAlteracoesPendentes]);

  const quadraSelecionada = useMemo(() => {
    return quadras.find((q) => q.id === quadraSelecionadaId) || null;
  }, [quadras, quadraSelecionadaId]);

  const totalGeralPlantas = useMemo(() => {
    return quadras.reduce((acc, q) => acc + totalPlantas(q), 0);
  }, [quadras]);

  const areaTotalTerreno = useMemo(() => {
    if (!terreno) return '0';
    const area = terreno.largura * terreno.comprimento;
    return Number.isInteger(area) ? area.toString() : area.toFixed(1);
  }, [terreno]);

  // Geometria do terreno e viewBox dinâmico com margens generosas para não esmagar nenhuma quadra
  const geometriaMapa = useMemo(() => {
    const larguraTerrenoPx = terreno
      ? Math.max(IMAGEM_LARGURA_PX, terreno.largura / PX_PARA_METRO)
      : Math.max(IMAGEM_LARGURA_PX, TERRENO_PADRAO_FRUTICULTURA.largura / PX_PARA_METRO);
    const alturaTerrenoPx = terreno
      ? Math.max(IMAGEM_ALTURA_PX, terreno.comprimento / PX_PARA_METRO)
      : Math.max(IMAGEM_ALTURA_PX, TERRENO_PADRAO_FRUTICULTURA.comprimento / PX_PARA_METRO);

    const terrenoRectX = -TERRENO_PAD_ORIGEM_PX;
    const terrenoRectY = -TERRENO_PAD_ORIGEM_PX;
    const terrenoRectW = larguraTerrenoPx + TERRENO_PAD_ORIGEM_PX * 2;
    const terrenoRectH = alturaTerrenoPx + TERRENO_PAD_ORIGEM_PX * 2;

    let minX = terrenoRectX;
    let maxX = terrenoRectX + terrenoRectW;
    let minY = terrenoRectY;
    let maxY = terrenoRectY + terrenoRectH;

    for (const q of quadras) {
      const lim = calcularLimitesQuadra(q);
      if (lim.minX - 16 < minX) minX = lim.minX - 16;
      if (lim.maxX + 16 > maxX) maxX = lim.maxX + 16;
      if (lim.minY - 16 < minY) minY = lim.minY - 16;
      if (lim.maxY + 16 > maxY) maxY = lim.maxY + 16;
    }

    const margemLateral = 28;
    const margemTopo = 42;
    const margemBase = 28;

    const viewBoxX = Math.floor(minX - margemLateral);
    const viewBoxY = Math.floor(minY - margemTopo);
    const viewBoxWidth = Math.ceil(maxX - minX + margemLateral * 2);
    const viewBoxHeight = Math.ceil(maxY - minY + margemTopo + margemBase);

    return {
      terrenoRectX,
      terrenoRectY,
      terrenoRectW,
      terrenoRectH,
      viewBoxX,
      viewBoxY,
      viewBoxWidth,
      viewBoxHeight,
    };
  }, [terreno, quadras]);

  const quadrasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return quadras;
    return quadras.filter(
      (q) =>
        q.codigo.toLowerCase().includes(termo) ||
        q.nome.toLowerCase().includes(termo) ||
        q.culturas.some((c) => c.toLowerCase().includes(termo))
    );
  }, [quadras, busca]);

  const selecionarQuadra = (q: QuadraPomarLayoutCompat) => {
    setQuadraSelecionadaId(q.id);
  };

  const abrirModalEditar = useCallback((q: QuadraPomarLayoutCompat) => {
    setQuadraSelecionadaId(q.id);
    setFormCodigo(q.codigo);
    setFormNome(q.nome);
    setFormCulturas(q.culturas.join(', '));
    setFormTipo(q.tipoFruteira);
    setFormColunas(q.colunas.toString());
    setFormLinhas(q.linhas.toString());
    setFormPassoX(q.passoX.toString());
    setFormPassoY(q.passoY.toString());
    setFormRotacao(q.rotacaoGraus.toString());
    setErroForm(null);
    setModalEditarAberto(true);
  }, []);

  useEffect(() => {
    if (isLoading || quadras.length === 0) return;
    const queryKey = searchParams.toString();
    if (handledSearchParamsRef.current === queryKey) return;

    const quadraParam = searchParams.get('quadra');
    if (quadraParam) {
      const alvo = quadras.find((q) => q.id === quadraParam);
      if (alvo) {
        handledSearchParamsRef.current = queryKey;
        setQuadraSelecionadaId(alvo.id);
        if (searchParams.get('editar') === 'true') {
          abrirModalEditar(alvo);
        }
      }
    }
  }, [isLoading, quadras, searchParams, abrirModalEditar]);

  // Aplica edição apenas no rascunho local (salvo ao clicar em Salvar)
  const aplicarEdicaoRascunho = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quadraSelecionada || salvando) return;

    const validacao = validarFormularioQuadra({
      codigo: formCodigo,
      nome: formNome,
      culturasTexto: formCulturas,
      colunasTexto: formColunas,
      linhasTexto: formLinhas,
      passoXTexto: formPassoX,
      passoYTexto: formPassoY,
      rotacaoTexto: formRotacao,
    });
    if (!validacao.ok) {
      setErroForm(validacao.erro);
      return;
    }

    const codigoDuplicado = quadras.some(
      (q) => q.id !== quadraSelecionada.id && q.codigo.trim().toUpperCase() === validacao.codigo
    );
    if (codigoDuplicado) {
      setErroForm('Já existe uma quadra ativa com o código informado.');
      return;
    }

    const atualizada: QuadraPomarLayoutCompat = {
      ...quadraSelecionada,
      codigo: validacao.codigo,
      nome: validacao.nome,
      culturas: validacao.culturas,
      tipoFruteira: formTipo,
      tipo: resolverTipoQuadra(formTipo),
      colunas: validacao.colunas,
      linhas: validacao.linhas,
      passoX: validacao.passoX,
      passoY: validacao.passoY,
      rotacaoGraus: validacao.rotacaoGraus,
    };

    setQuadras((antigas) => antigas.map((q) => (q.id === atualizada.id ? atualizada : q)));
    setModalEditarAberto(false);
    setActionAlert(null);
    exibirSucesso(`Alterações da quadra ${atualizada.nome} aplicadas. Clique em Salvar para confirmar.`);
  };

  const abrirModalNova = () => {
    const proximoCodigo = gerarCodigoDuplicado('Q', quadras);
    setFormCodigo(proximoCodigo);
    setFormNome(`Nova Quadra ${quadras.length + 1}`);
    setFormCulturas('Laranja');
    setFormTipo('citros');
    setFormColunas('6');
    setFormLinhas('4');
    setFormPassoX('25');
    setFormPassoY('25');
    setFormRotacao('0');
    setErroForm(null);
    setModalNovaQuadra(true);
  };

  // Adiciona nova quadra ao rascunho local (salva ao clicar em Salvar)
  const aplicarNovaQuadraRascunho = (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;

    const validacao = validarFormularioQuadra({
      codigo: formCodigo,
      nome: formNome,
      culturasTexto: formCulturas,
      colunasTexto: formColunas,
      linhasTexto: formLinhas,
      passoXTexto: formPassoX,
      passoYTexto: formPassoY,
      rotacaoTexto: formRotacao,
    });
    if (!validacao.ok) {
      setErroForm(validacao.erro);
      return;
    }

    const codigoDuplicado = quadras.some(
      (q) => q.codigo.trim().toUpperCase() === validacao.codigo
    );
    if (codigoDuplicado) {
      setErroForm('Já existe uma quadra ativa com o código informado.');
      return;
    }

    const novoId = `${DRAFT_ID_PREFIX}${Date.now()}-${draftCounterRef.current++}`;
    const nova: QuadraPomarLayoutCompat = {
      id: novoId,
      codigo: validacao.codigo,
      nome: validacao.nome,
      culturas: validacao.culturas,
      tipoFruteira: formTipo,
      tipo: resolverTipoQuadra(formTipo),
      origemPx: { x: 400, y: 300 },
      colunas: validacao.colunas,
      linhas: validacao.linhas,
      passoX: validacao.passoX,
      passoY: validacao.passoY,
      larguraPx: formTipo === 'uva' ? 180 : 22,
      alturaPx: formTipo === 'uva' ? 14 : 22,
      rotacaoGraus: validacao.rotacaoGraus,
      versao: 0,
      podeEditar: true,
      responsaveis: [],
    };

    setQuadras((antigas) => [...antigas, nova]);
    setQuadraSelecionadaId(nova.id);
    setModalNovaQuadra(false);
    setActionAlert(null);
    exibirSucesso(`Quadra ${nova.nome} adicionada ao rascunho. Clique em Salvar para confirmar.`);
  };

  // Aplica dimensões do terreno no rascunho local
  const aplicarTerrenoRascunho = (e: React.FormEvent) => {
    e.preventDefault();
    if (!terreno || salvando) return;

    const largura = Number(formTerrenoLargura);
    const comprimento = Number(formTerrenoComprimento);
    const nomeLimpo = formTerrenoNome.trim() || terreno.nomeArea || TERRENO_PADRAO_FRUTICULTURA.nomeArea;

    if (!Number.isFinite(largura) || largura < 10 || largura > 200) {
      setErroTerreno('A largura do terreno deve estar entre 10m e 200m.');
      return;
    }
    if (!Number.isFinite(comprimento) || comprimento < 10 || comprimento > 300) {
      setErroTerreno('O comprimento do terreno deve estar entre 10m e 300m.');
      return;
    }

    const larguraFinal = Number(largura.toFixed(2));
    const comprimentoFinal = Number(comprimento.toFixed(2));

    setTerreno({
      ...terreno,
      nomeArea: nomeLimpo,
      largura: larguraFinal,
      comprimento: comprimentoFinal,
      areaTotalM2: Number((larguraFinal * comprimentoFinal).toFixed(2)),
    });
    setModalTerrenoAberto(false);
    setActionAlert(null);
    exibirSucesso(
      `Dimensões do terreno (${larguraFinal}m × ${comprimentoFinal}m) aplicadas. Clique em Salvar para confirmar.`
    );
  };

  // Gira 90° apenas no rascunho local
  const handleGirar90Graus = () => {
    if (!quadraSelecionada || salvando) return;
    const novaRotacao = Math.round(((quadraSelecionada.rotacaoGraus + 90) % 360) * 100) / 100;
    setQuadras((antigas) =>
      antigas.map((q) =>
        q.id === quadraSelecionada.id ? { ...q, rotacaoGraus: novaRotacao } : q
      )
    );
    setActionAlert(null);
    exibirSucesso(
      `Quadra ${quadraSelecionada.nome} rotacionada para ${novaRotacao}°. Clique em Salvar para confirmar.`
    );
  };

  // Duplica quadra apenas no rascunho local
  const handleDuplicarQuadra = () => {
    if (!quadraSelecionada || isQuadraEquipamento(quadraSelecionada) || salvando) return;

    const origem = quadraSelecionada;
    const novoCodigo = gerarCodigoDuplicado(origem.codigo, quadras);
    const novoNome = `${origem.nome} (Cópia)`.slice(0, 120);
    const novaOrigemX = Math.max(0, Math.round(origem.origemPx.x + 28));
    const novaOrigemY = Math.max(0, Math.round(origem.origemPx.y + 28));
    const novoId = `${DRAFT_ID_PREFIX}${Date.now()}-${draftCounterRef.current++}`;

    const copia: QuadraPomarLayoutCompat = {
      ...origem,
      id: novoId,
      codigo: novoCodigo,
      nome: novoNome,
      origemPx: { x: novaOrigemX, y: novaOrigemY },
      culturas: [...origem.culturas],
      versao: 0,
      responsaveis: [],
    };

    setQuadras((antigas) => [...antigas, copia]);
    setQuadraSelecionadaId(copia.id);
    setActionAlert(null);
    exibirSucesso(`Quadra ${copia.codigo} duplicada no rascunho. Clique em Salvar para confirmar.`);
  };

  // Marca exclusão apenas no rascunho local
  const confirmarExclusaoRascunho = () => {
    if (!quadraParaExcluir || salvando) return;
    const alvo = quadraParaExcluir;

    setQuadras((antigas) => {
      const restantes = antigas.filter((q) => q.id !== alvo.id);
      setQuadraSelecionadaId((atual) =>
        atual === alvo.id ? (restantes[0]?.id ?? null) : atual
      );
      return restantes;
    });
    setQuadraParaExcluir(null);
    setActionAlert(null);
    if (isDraftId(alvo.id)) {
      exibirSucesso(`Quadra ${alvo.nome} removida do rascunho.`);
    } else {
      exibirSucesso(`Quadra ${alvo.nome} marcada para exclusão. Clique em Salvar para confirmar.`);
    }
  };

  const handleDescartarAlteracoes = () => {
    if (salvando || !temAlteracoesPendentes) return;
    setQuadras(quadrasServidor);
    setTerreno(terrenoServidor);
    setQuadraSelecionadaId((atual) =>
      atual && quadrasServidor.some((q) => q.id === atual)
        ? atual
        : (quadrasServidor[0]?.id ?? null)
    );
    setActionAlert(null);
    exibirSucesso('Alterações descartadas.');
  };

  // Salva todas as alterações pendentes no backend na ordem segura
  const handleSalvarTudo = async () => {
    if (salvando || isLoading) return;
    if (!temAlteracoesPendentes) {
      exibirSucesso('Nenhuma alteração pendente.');
      return;
    }

    setSalvando(true);
    setActionAlert(null);

    let servidorAtual = [...quadrasServidor];
    let listaAtual = [...quadras];
    let terrenoSrvAtual = terrenoServidor;
    let terrenoLocalAtual = terreno;
    let selecionadoAtual = quadraSelecionadaId;

    const sincronizarEstados = () => {
      setQuadrasServidor(servidorAtual);
      setQuadras(listaAtual);
      setTerrenoServidor(terrenoSrvAtual);
      setTerreno(terrenoLocalAtual);
      setQuadraSelecionadaId(selecionadoAtual);
    };

    try {
      // 1. Remover quadras excluídas primeiro (libera códigos únicos)
      for (const alvo of alteracoesPendentes.paraExcluir) {
        await fruticulturaService.removerQuadra(alvo.id);
        servidorAtual = servidorAtual.filter((q) => q.id !== alvo.id);
      }

      // 2. Atualizar dimensões do terreno, se modificadas
      if (alteracoesPendentes.terrenoModificado && terrenoLocalAtual && terrenoSrvAtual) {
        const novoTerreno = await fruticulturaService.atualizarTerreno({
          nomeArea: terrenoLocalAtual.nomeArea?.trim() || terrenoSrvAtual.nomeArea,
          largura: Number(terrenoLocalAtual.largura.toFixed(2)),
          comprimento: Number(terrenoLocalAtual.comprimento.toFixed(2)),
          espacamentoGrade: terrenoLocalAtual.espacamentoGrade ?? 1,
          tipoFormato: terrenoLocalAtual.tipoFormato ?? 'RETANGULAR',
          versao: terrenoSrvAtual.versao,
        });
        terrenoSrvAtual = novoTerreno;
        terrenoLocalAtual = novoTerreno;
      }

      // 3. Atualizar quadras existentes modificadas
      for (const item of alteracoesPendentes.paraAtualizar) {
        const orig = servidorAtual.find((q) => q.id === item.id);
        const payload = quadraLayoutCompatToInput({
          ...item,
          origemPx: {
            x: Math.max(0, Math.round(item.origemPx.x)),
            y: Math.max(0, Math.round(item.origemPx.y)),
          },
          versao: orig?.versao ?? item.versao,
        });
        const atualizadaApi = await fruticulturaService.atualizarQuadra(item.id, payload);
        const atualizada = quadraApiToLayoutCompat(atualizadaApi);
        servidorAtual = servidorAtual.map((q) => (q.id === atualizada.id ? atualizada : q));
        listaAtual = listaAtual.map((q) => (q.id === atualizada.id ? atualizada : q));
      }

      // 4. Criar novas quadras adicionadas ou duplicadas
      for (const nova of alteracoesPendentes.paraCriar) {
        const payload = quadraLayoutCompatToInput({
          codigo: nova.codigo,
          nome: nova.nome,
          culturas: nova.culturas,
          tipoFruteira: nova.tipoFruteira,
          tipo: nova.tipo,
          origemPx: {
            x: Math.max(0, Math.round(nova.origemPx.x)),
            y: Math.max(0, Math.round(nova.origemPx.y)),
          },
          colunas: nova.colunas,
          linhas: nova.linhas,
          passoX: nova.passoX,
          passoY: nova.passoY,
          larguraPx: nova.larguraPx,
          alturaPx: nova.alturaPx,
          rotacaoGraus: nova.rotacaoGraus,
        });
        const criadaApi = await fruticulturaService.criarQuadra(payload);
        const criada = quadraApiToLayoutCompat(criadaApi);
        servidorAtual = [...servidorAtual, criada];
        listaAtual = listaAtual.map((q) => (q.id === nova.id ? criada : q));
        if (selecionadoAtual === nova.id) {
          selecionadoAtual = criada.id;
        }
      }

      sincronizarEstados();
      exibirSucesso('Alterações salvas com sucesso!');
    } catch (err: unknown) {
      sincronizarEstados();
      if (err instanceof FruticulturaConflictError && err.isVersionConflict) {
        setActionAlert({
          message: err.message,
          isVersionConflict: true,
        });
      } else {
        setActionAlert({
          message: err instanceof Error ? err.message : 'Não foi possível salvar as alterações.',
        });
      }
    } finally {
      setSalvando(false);
    }
  };

  // Conversão precisa de coordenadas do mouse para o viewBox SVG
  const clientParaSvg = (clientX: number, clientY: number): { x: number; y: number } | null => {
    if (!svgRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const scaleX = geometriaMapa.viewBoxWidth / rect.width;
    const scaleY = geometriaMapa.viewBoxHeight / rect.height;
    return {
      x: geometriaMapa.viewBoxX + (clientX - rect.left) * scaleX,
      y: geometriaMapa.viewBoxY + (clientY - rect.top) * scaleY,
    };
  };

  // Drag & drop handlers (atualizam apenas rascunho; só persistem ao clicar em Salvar)
  const handleMouseDownQuadra = (e: React.MouseEvent, q: QuadraPomarLayoutCompat) => {
    e.stopPropagation();
    if (salvando) return;

    setQuadraSelecionadaId(q.id);
    setArrastandoId(q.id);
    dragStartRef.current = {
      id: q.id,
      origemPx: { x: q.origemPx.x, y: q.origemPx.y },
    };

    const pt = clientParaSvg(e.clientX, e.clientY);
    if (pt) {
      dragOffsetRef.current = {
        dx: pt.x - q.origemPx.x,
        dy: pt.y - q.origemPx.y,
      };
    }
  };

  const handleMouseMoveSvg = (e: React.MouseEvent) => {
    if (!arrastandoId) return;
    const pt = clientParaSvg(e.clientX, e.clientY);
    if (!pt) return;

    const novaOrigemX = Math.max(0, Math.round(pt.x - dragOffsetRef.current.dx));
    const novaOrigemY = Math.max(0, Math.round(pt.y - dragOffsetRef.current.dy));

    setQuadras((antigas) =>
      antigas.map((q) => {
        if (q.id !== arrastandoId) return q;
        return {
          ...q,
          origemPx: { x: novaOrigemX, y: novaOrigemY },
        };
      })
    );
  };

  const handleMouseUpSvg = () => {
    if (!arrastandoId) return;
    const idArrastado = arrastandoId;
    const origemInicial = dragStartRef.current;
    setArrastandoId(null);
    dragStartRef.current = null;

    const alvo = quadras.find((q) => q.id === idArrastado);
    if (!alvo || !origemInicial || origemInicial.id !== idArrastado) return;

    const mudouPosicao =
      alvo.origemPx.x !== origemInicial.origemPx.x ||
      alvo.origemPx.y !== origemInicial.origemPx.y;
    if (mudouPosicao) {
      exibirSucesso(`Posição da quadra ${alvo.nome} ajustada. Clique em Salvar para confirmar.`);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 font-sans pb-12 select-none">
      {/* Top Header padronizado com Olericultura */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-emerald-950/10 bg-white/95 px-4 backdrop-blur-md sm:px-6 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu de navegação do sistema"
            className="group flex h-10 items-center gap-2 rounded-2xl bg-[#27633b] px-3.5 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition cursor-pointer"
            title="Menu do Sistema Terrarium"
          >
            <Menu className="h-4 w-4 transition group-hover:rotate-6" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>

          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-slate-900 text-base sm:text-lg tracking-tight">
              Editor de Layout do Pomar
            </h1>
            <span className="rounded-full bg-[#27633b]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#27633b]">
              UEP Fruticultura
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Alternador de Modo: Planta Baixa vs Lista Detalhada */}
          {!isLoading && !pageError && (
            <div className="hidden sm:flex items-center rounded-2xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setModoVisualizacao('mapa2d')}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  modoVisualizacao === 'mapa2d'
                    ? 'bg-white text-[#27633b] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Planta Baixa</span>
              </button>
              <button
                type="button"
                onClick={() => setModoVisualizacao('tabela')}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  modoVisualizacao === 'tabela'
                    ? 'bg-white text-[#27633b] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>Lista Detalhada</span>
              </button>
            </div>
          )}

          {temAlteracoesPendentes && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDescartarAlteracoes}
              disabled={isLoading || salvando}
              leftIcon={<Undo2 className="h-3.5 w-3.5" />}
              title="Descartar alterações não salvas"
            >
              <span className="hidden md:inline">Descartar</span>
            </Button>
          )}

          <Button
            type="button"
            variant={temAlteracoesPendentes ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => void handleSalvarTudo()}
            disabled={isLoading || Boolean(pageError) || salvando || !temAlteracoesPendentes}
            isLoading={salvando}
            leftIcon={<Save className="h-3.5 w-3.5" />}
            title={
              temAlteracoesPendentes
                ? 'Salvar alterações pendentes do layout'
                : 'Nenhuma alteração pendente para salvar'
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <span>Salvar</span>
              {temAlteracoesPendentes && (
                <span className="h-2 w-2 rounded-full bg-[#9ec24b]" aria-hidden="true" />
              )}
            </span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={abrirModalNova}
            disabled={isLoading || Boolean(pageError) || salvando}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            <span>Nova Quadra</span>
          </Button>
        </div>
      </header>

      {/* Main Studio Area */}
      <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8 space-y-4">
        {/* Notificação de Sucesso */}
        {mensagemSucesso && (
          <div
            role="status"
            className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950 flex items-center gap-2 shadow-xs animate-in fade-in"
          >
            <CheckCircle2 className="h-4 w-4 text-[#27633b] shrink-0" />
            <span>{mensagemSucesso}</span>
          </div>
        )}

        {/* Notificação de Erro / Conflito 409 */}
        {actionAlert && (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900 flex flex-wrap items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
              <span>{actionAlert.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {actionAlert.isVersionConflict && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void carregarDados({ mostrarFeedback: true })}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Recarregar layout atual
                </Button>
              )}
              <button
                type="button"
                onClick={() => setActionAlert(null)}
                aria-label="Fechar alerta"
                className="rounded-lg p-1 text-red-500 hover:bg-red-100 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Alternador mobile */}
        {!isLoading && !pageError && (
          <div className="flex sm:hidden items-center justify-between gap-2">
            <div className="flex items-center rounded-2xl bg-white p-1 border border-emerald-950/10 shadow-xs">
              <button
                type="button"
                onClick={() => setModoVisualizacao('mapa2d')}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  modoVisualizacao === 'mapa2d'
                    ? 'bg-[#27633b] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Planta Baixa</span>
              </button>
              <button
                type="button"
                onClick={() => setModoVisualizacao('tabela')}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  modoVisualizacao === 'tabela'
                    ? 'bg-[#27633b] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>Lista Detalhada</span>
              </button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-3xl border border-emerald-950/10 bg-white p-14 text-center shadow-sm"
          >
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              Carregando layout do Pomar...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Carregando quadras, culturas e espaçamentos da UEP Fruticultura.
            </p>
          </div>
        ) : pageError ? (
          <div
            role="alert"
            className="mx-auto max-w-lg rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm space-y-3"
          >
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                pageError.status === 403
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {pageError.status === 403 ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <AlertCircle className="h-6 w-6" />
              )}
            </div>
            <h2 className="text-base font-extrabold text-slate-900">
              {pageError.status === 403
                ? 'Acesso negado à configuração do Pomar'
                : 'Não foi possível carregar o layout do Pomar'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">{pageError.message}</p>
            <div className="pt-2 flex justify-center">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void carregarDados()}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        ) : quadras.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#225430]/25 bg-white/80 p-12 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#27633b]/10 text-[#27633b]">
              <TreeDeciduous className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-base font-extrabold text-slate-900">
              Nenhuma quadra cadastrada no Pomar
            </h2>
            <p className="mt-1.5 mx-auto max-w-md text-xs text-slate-500 leading-relaxed">
              Crie a primeira quadra da UEP Fruticultura para começar a organizar as culturas,
              fileiras e espaçamentos na planta baixa.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={abrirModalNova}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Nova Quadra
              </Button>
            </div>
          </div>
        ) : modoVisualizacao === 'mapa2d' ? (
          /* ======================================================== */
          /* MODO STUDIO 2D: MAPA INTEGRADO À PÁGINA + PAINEL VERDE   */
          /* ======================================================== */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* ÁREA DO MAPA 2D INTEGRADA DIRETAMENTE NO FUNDO DA PÁGINA */}
            <div className="lg:col-span-8 flex flex-col">
              {/* Barra superior de instruções e edição do tamanho do terreno (igual à Olericultura) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#225430]/15 text-xs">
                <div className="flex items-center gap-2 text-[#1f4229]">
                  <Move className="h-4 w-4 text-[#27633b] shrink-0" />
                  <span className="font-medium">
                    Clique em uma quadra e <strong>arraste</strong> para reposicioná-la na grade
                  </span>
                </div>

                {terreno && (
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={() => {
                      setFormTerrenoLargura(terreno.largura.toString());
                      setFormTerrenoComprimento(terreno.comprimento.toString());
                      setFormTerrenoNome(terreno.nomeArea || '');
                      setErroTerreno(null);
                      setModalTerrenoAberto(true);
                    }}
                    aria-label="Configurar tamanho real do terreno"
                    className="inline-flex items-center gap-2 rounded-full bg-[#225430]/10 px-3.5 py-1.5 text-xs font-bold text-[#1b4426] hover:bg-[#225430]/15 transition cursor-pointer disabled:opacity-50"
                    title="Configurar dimensões reais do terreno"
                  >
                    <Ruler className="h-3.5 w-3.5 text-[#225430]" />
                    <span>
                      Terreno: {terreno.largura}m &times; {terreno.comprimento}m (
                      {areaTotalTerreno} m&sup2;)
                    </span>
                    <span className="text-[10px] uppercase font-extrabold tracking-wider text-[#225430] underline underline-offset-2 ml-0.5">
                      Editar
                    </span>
                  </button>
                )}
              </div>

              {/* Viewport SVG diretamente integrado ao fundo #f5f8f3, com folga nas bordas */}
              <div className="relative mt-4 w-full cursor-crosshair">
                <svg
                  ref={svgRef}
                  data-testid="pomar-layout-svg"
                  viewBox={`${geometriaMapa.viewBoxX} ${geometriaMapa.viewBoxY} ${geometriaMapa.viewBoxWidth} ${geometriaMapa.viewBoxHeight}`}
                  className="w-full h-auto max-h-[640px]"
                  onMouseMove={handleMouseMoveSvg}
                  onMouseUp={handleMouseUpSvg}
                  onMouseLeave={handleMouseUpSvg}
                >
                  <defs>
                    <pattern id="gridPomarMinor" width="25" height="25" patternUnits="userSpaceOnUse">
                      <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#d5e2cd" strokeWidth="0.7" />
                    </pattern>
                    <pattern id="gridPomarMajor" width="125" height="125" patternUnits="userSpaceOnUse">
                      <rect width="125" height="125" fill="url(#gridPomarMinor)" />
                      <path d="M 125 0 L 0 0 0 125" fill="none" stroke="#b9cfad" strokeWidth="1.2" />
                    </pattern>
                  </defs>

                  {/* Fundo integrado à página */}
                  <rect
                    x={geometriaMapa.viewBoxX}
                    y={geometriaMapa.viewBoxY}
                    width={geometriaMapa.viewBoxWidth}
                    height={geometriaMapa.viewBoxHeight}
                    fill="#f5f8f3"
                  />

                  {/* Delimitação visual do terreno do pomar (tracejado verde-escuro com folga real) */}
                  <rect
                    x={geometriaMapa.terrenoRectX}
                    y={geometriaMapa.terrenoRectY}
                    width={geometriaMapa.terrenoRectW}
                    height={geometriaMapa.terrenoRectH}
                    rx="20"
                    fill="url(#gridPomarMajor)"
                    stroke="#225430"
                    strokeWidth="2.6"
                    strokeDasharray="12 7"
                  />

                  {/* Rótulo da largura posicionado ACIMA da borda tracejada, sem sobrepor quadras */}
                  <text
                    x={geometriaMapa.terrenoRectX + geometriaMapa.terrenoRectW / 2}
                    y={geometriaMapa.terrenoRectY - 16}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#225430"
                    fontSize="14"
                    fontWeight="bold"
                  >
                    Largura Real do Terreno: {terreno?.largura ?? TERRENO_PADRAO_FRUTICULTURA.largura}m
                  </text>

                  {/* Renderização das Quadras e Parcelas */}
                  {quadras.map((q) => {
                    const isSelecionada = q.id === quadraSelecionadaId;
                    const isArrastando = q.id === arrastandoId;
                    const isEquipamento = isQuadraEquipamento(q);
                    const paleta = CORES_FRUTEIRAS[q.tipoFruteira];
                    const larguraTotalPx = Math.max(q.larguraPx, (q.colunas - 1) * q.passoX + q.larguraPx);
                    const alturaTotalPx = Math.max(q.alturaPx, (q.linhas - 1) * q.passoY + q.alturaPx);

                    return (
                      <g
                        key={q.id}
                        data-testid={`quadra-svg-${q.id}`}
                        transform={`translate(${q.origemPx.x}, ${q.origemPx.y}) rotate(${q.rotacaoGraus})`}
                        onMouseDown={(e) => handleMouseDownQuadra(e, q)}
                        className="cursor-grab active:cursor-grabbing transition-opacity"
                        opacity={isArrastando ? 0.85 : 1}
                      >
                        {/* Contorno externo da quadra com destaque verde-oliva quando selecionada */}
                        <rect
                          x={-6}
                          y={-6}
                          width={larguraTotalPx + 12}
                          height={alturaTotalPx + 12}
                          rx={8}
                          fill={
                            isEquipamento
                              ? isSelecionada
                                ? 'rgba(34, 84, 48, 0.16)'
                                : 'rgba(71, 85, 105, 0.12)'
                              : isSelecionada
                                ? 'rgba(34, 84, 48, 0.22)'
                                : 'rgba(101, 67, 33, 0.14)'
                          }
                          stroke={
                            isSelecionada
                              ? '#8eb841'
                              : isEquipamento
                                ? '#475569'
                                : '#5c4033'
                          }
                          strokeWidth={isSelecionada ? 3.2 : 1.4}
                          filter={
                            isSelecionada
                              ? 'drop-shadow(0px 0px 4px rgba(142, 184, 65, 0.75))'
                              : undefined
                          }
                        />

                        {isEquipamento ? (
                          <rect
                            x={0}
                            y={0}
                            width={q.larguraPx}
                            height={q.alturaPx}
                            rx={5}
                            fill={isSelecionada ? '#225430' : '#475569'}
                            stroke={isSelecionada ? '#9ec24b' : '#334155'}
                            strokeWidth={1.6}
                          />
                        ) : (
                          Array.from({ length: q.linhas }).map((_, r) =>
                            Array.from({ length: q.colunas }).map((_, c) => (
                              <rect
                                key={`${r}-${c}`}
                                x={c * q.passoX}
                                y={r * q.passoY}
                                width={q.larguraPx}
                                height={q.alturaPx}
                                rx={3.5}
                                fill={isSelecionada ? '#225430' : paleta.copa}
                                fillOpacity={isSelecionada ? 0.94 : 0.88}
                                stroke={isSelecionada ? '#d7e6b7' : '#3b2416'}
                                strokeWidth={isSelecionada ? 1 : 0.7}
                              />
                            ))
                          )
                        )}

                        {/* Etiqueta legível de identificação no mapa */}
                        <g className="pointer-events-none select-none">
                          <rect
                            x={larguraTotalPx / 2 - Math.min(72, Math.max(26, q.nome.length * 4.2 + 12))}
                            y={alturaTotalPx / 2 - 11}
                            width={Math.min(144, Math.max(52, q.nome.length * 8.4 + 24))}
                            height={22}
                            rx={6}
                            fill={isSelecionada ? '#1b4326' : 'rgba(20, 35, 24, 0.84)'}
                            stroke={isSelecionada ? '#9ec24b' : 'rgba(255, 255, 255, 0.35)'}
                            strokeWidth={1}
                          />
                          <text
                            x={larguraTotalPx / 2}
                            y={alturaTotalPx / 2 + 1}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="11"
                            fontWeight="bold"
                            fill="#ffffff"
                          >
                            {q.nome}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </svg>

                {/* Entrada do Pomar posicionada abaixo do mapa, sem nunca sobrepor nenhuma quadra */}
                <div className="mt-2 flex justify-center">
                  <span className="rounded-full bg-[#225430] px-4 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f5f8f3] shadow-sm flex items-center gap-2">
                    <span>&darr;</span>
                    <span>Entrada do Pomar</span>
                  </span>
                </div>
              </div>

              {/* Legenda limpa diretamente sobre o fundo da página */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 pt-3 border-t border-[#225430]/15">
                <div className="flex flex-wrap items-center gap-5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#386641] border border-[#5c4033]" />
                    <span>Quadras de Fruteiras</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#225430] ring-2 ring-[#8eb841]" />
                    <span>Quadra Selecionada</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#475569]" />
                    <span>Infraestrutura / Equipamentos</span>
                  </div>
                </div>

                <div className="text-[11px] text-slate-500">
                  Total renderizado:{' '}
                  <strong className="text-[#1f4229]">
                    {quadras.length} quadras • {totalGeralPlantas} plantas
                  </strong>
                </div>
              </div>
            </div>

            {/* PAINEL LATERAL VERDE-ESCURO (PADRONIZADO COM OLERICULTURA) */}
            <aside className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#255934] to-[#1b4326] p-6 sm:p-7 text-[#f7f6f0] shadow-xl shadow-[#1b4326]/20 lg:sticky lg:top-22">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#d7e6b7]/80">
                  Inspetor da Quadra
                </h2>
                {quadraSelecionada && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#d7e6b7]">
                    <span
                      className="h-2.5 w-2.5 rounded-full ring-2 ring-white/25"
                      style={{ backgroundColor: CORES_FRUTEIRAS[quadraSelecionada.tipoFruteira].copa }}
                    />
                    {TIPO_QUADRA_LABEL[quadraSelecionada.tipo]}
                  </span>
                )}
              </div>

              {quadraSelecionada ? (
                <div className="space-y-5">
                  {/* Cabeçalho da quadra selecionada */}
                  <div className="border-b border-white/15 pb-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-lg bg-[#9ec24b] px-3 py-1 font-mono text-xs font-black tracking-wide text-[#14331d]">
                        {quadraSelecionada.codigo}
                      </span>
                      <span className="text-[11px] font-semibold text-[#d7e6b7]/85">
                        Versão <strong className="text-white">v{quadraSelecionada.versao}</strong>
                      </span>
                    </div>

                    <h3 className="mt-3 text-xl font-extrabold tracking-tight text-white">
                      {quadraSelecionada.nome}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-[#d7e6b7]/95">
                      {quadraSelecionada.culturas.join(', ')}
                    </p>
                  </div>

                  {/* Posição & Geometria */}
                  <div className="border-b border-white/15 pb-5 space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-[#d7e6b7] flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#9ec24b]" />
                      Posição & Geometria
                    </span>

                    <div className="grid grid-cols-2 gap-5 pt-1">
                      <div>
                        <span className="text-[11px] text-white/65 block">Posição (X, Y)</span>
                        <span className="mt-0.5 block font-mono text-lg font-extrabold text-white">
                          {quadraSelecionada.origemPx.x}, {quadraSelecionada.origemPx.y}
                        </span>
                        <span className="text-[10px] text-white/60">origem na planta (px)</span>
                      </div>
                      <div className="border-l border-white/15 pl-4">
                        <span className="text-[11px] text-white/65 block">Rotação</span>
                        <span className="mt-0.5 block font-mono text-lg font-extrabold text-white">
                          {quadraSelecionada.rotacaoGraus}°
                        </span>
                        <span className="text-[10px] text-white/60">ângulo de alinhamento</span>
                      </div>
                    </div>

                    {quadraSelecionada.responsaveis && quadraSelecionada.responsaveis.length > 0 && (
                      <div className="rounded-xl border border-white/10 bg-white/8 px-3.5 py-2.5 space-y-1.5">
                        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#d7e6b7]">
                          <Users className="h-3 w-3 text-[#9ec24b]" />
                          Responsáveis vinculados ({quadraSelecionada.responsaveis.length})
                        </span>
                        <p className="text-[11px] text-white/90 leading-relaxed">
                          {quadraSelecionada.responsaveis.map((r) => r.nome).join(', ')}
                        </p>
                      </div>
                    )}

                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Arraste diretamente no mapa para reposicionar e clique em Salvar para confirmar.
                    </p>
                  </div>

                  {/* Ações limpas seguindo hierarquia da Olericultura */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={handleGirar90Graus}
                        title="Girar a quadra em 90 graus"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition cursor-pointer disabled:opacity-40"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        <span>Girar 90°</span>
                      </button>

                      <button
                        type="button"
                        disabled={salvando || isQuadraEquipamento(quadraSelecionada)}
                        onClick={handleDuplicarQuadra}
                        title="Duplicar quadra no pomar"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Duplicar</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() => abrirModalEditar(quadraSelecionada)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#9ec24b] px-4 py-2.5 text-xs font-extrabold text-[#14331d] hover:bg-[#b0d45e] transition cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>Editar Plantações & Geometria</span>
                    </button>

                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() => setQuadraParaExcluir(quadraSelecionada)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-300/40 bg-red-500/20 px-4 py-2.5 text-xs font-bold text-red-100 hover:bg-red-500/35 transition cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Excluir Quadra</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-white/70">
                  <Compass className="mx-auto h-12 w-12 text-[#9ec24b]/80" />
                  <p className="mt-3 text-xs font-semibold">
                    Clique em uma quadra no mapa para inspecionar e editar
                  </p>
                </div>
              )}
            </aside>
          </div>
        ) : (
          /* ======================================================== */
          /* MODO LISTA DETALHADA (CARDS PADRONIZADOS COM OLERICULTURA) */
          /* ======================================================== */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar por código, nome ou cultura..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#27633b] focus:outline-hidden"
                />
              </div>

              <span className="text-xs text-slate-500">
                Exibindo <strong className="text-[#1f4229]">{quadrasFiltradas.length}</strong> de{' '}
                <strong className="text-[#1f4229]">{quadras.length}</strong> quadras &bull;{' '}
                <strong className="text-[#1f4229]">{totalGeralPlantas}</strong> plantas
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {quadrasFiltradas.map((q) => {
                const isSelecionada = q.id === quadraSelecionadaId;
                return (
                  <div
                    key={q.id}
                    onClick={() => selecionarQuadra(q)}
                    className={`rounded-3xl border bg-white p-5 shadow-xs transition flex flex-col justify-between cursor-pointer ${
                      isSelecionada
                        ? 'border-[#27633b] ring-2 ring-[#27633b]/15'
                        : 'border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold bg-[#27633b] text-white px-2.5 py-1 rounded-xl">
                          {q.codigo}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: CORES_FRUTEIRAS[q.tipoFruteira].copa }}
                          />
                          {TIPO_QUADRA_LABEL[q.tipo]}
                        </span>
                      </div>

                      <h4 className="mt-3 text-sm font-bold text-slate-900">{q.nome}</h4>
                      <p className="text-xs text-emerald-800 font-semibold">
                        {q.culturas.join(', ')}
                      </p>

                      <div className="mt-3 rounded-2xl bg-[#f5f8f3] border border-emerald-950/5 p-3 text-[11px] space-y-1 text-slate-600">
                        <div>
                          Plantio:{' '}
                          <strong className="text-slate-800">
                            {isQuadraEquipamento(q)
                              ? 'Infraestrutura (sem plantas)'
                              : `${totalPlantas(q)} plantas (${q.colunas} × ${q.linhas})`}
                          </strong>
                        </div>
                        <div>
                          Espaçamento:{' '}
                          <strong className="text-slate-800">
                            {q.passoX} × {q.passoY} px
                          </strong>
                        </div>
                        <div>
                          Posição & Rotação:{' '}
                          <strong className="font-mono text-slate-800">
                            ({q.origemPx.x}, {q.origemPx.y}) • {q.rotacaoGraus}°
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={salvando}
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuadraParaExcluir(q);
                        }}
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        title="Excluir quadra"
                      >
                        Excluir
                      </Button>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQuadraSelecionadaId(q.id);
                            setModoVisualizacao('mapa2d');
                          }}
                          leftIcon={<Layers className="h-3.5 w-3.5" />}
                        >
                          Ver no Mapa
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={salvando}
                          onClick={(e) => {
                            e.stopPropagation();
                            abrirModalEditar(q);
                          }}
                          leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                          title="Editar quadra"
                        >
                          Editar
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* MODAL: EDITAR / CRIAR QUADRA */}
      {(modalEditarAberto || modalNovaQuadra) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in"
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-emerald-950/10 bg-white p-6 sm:p-7 shadow-2xl max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#27633b]/10 text-[#27633b]">
                  <TreeDeciduous className="h-5 w-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {modalEditarAberto ? `Editar ${formNome}` : 'Cadastrar Nova Quadra no Pomar'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => {
                  setModalEditarAberto(false);
                  setModalNovaQuadra(false);
                }}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={(e) =>
                modalEditarAberto ? aplicarEdicaoRascunho(e) : aplicarNovaQuadraRascunho(e)
              }
              className="mt-4 space-y-3.5 text-xs"
            >
              {erroForm && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{erroForm}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quadra-codigo" className="block font-bold text-slate-700">
                    Código
                  </label>
                  <input
                    id="quadra-codigo"
                    type="text"
                    value={formCodigo}
                    onChange={(e) => setFormCodigo(e.target.value)}
                    placeholder="Ex: BA, GO1, UV"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-bold uppercase focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-tipo" className="block font-bold text-slate-700">
                    Espécie Frutífera
                  </label>
                  <select
                    id="quadra-tipo"
                    value={formTipo}
                    onChange={(e) => setFormTipo(e.target.value as TipoFruteira)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  >
                    {TIPOS_FRUTEIRAS_OPCOES.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="quadra-nome" className="block font-bold text-slate-700">
                  Nome da Quadra / Bloco
                </label>
                <input
                  id="quadra-nome"
                  type="text"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  placeholder="Ex: Goiaba Paluma • Bloco Norte"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="quadra-culturas" className="block font-bold text-slate-700">
                  Culturas Plantadas (separadas por vírgula)
                </label>
                <input
                  id="quadra-culturas"
                  type="text"
                  value={formCulturas}
                  onChange={(e) => setFormCulturas(e.target.value)}
                  placeholder="Ex: Laranja, Limão, Caju"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="quadra-colunas" className="block font-bold text-slate-700">
                    Colunas (por linha)
                  </label>
                  <input
                    id="quadra-colunas"
                    type="number"
                    min="1"
                    max="200"
                    value={formColunas}
                    onChange={(e) => setFormColunas(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-linhas" className="block font-bold text-slate-700">
                    Linhas (fileiras)
                  </label>
                  <input
                    id="quadra-linhas"
                    type="number"
                    min="1"
                    max="200"
                    value={formLinhas}
                    onChange={(e) => setFormLinhas(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="quadra-passo-x" className="block font-bold text-slate-700">
                    Passo X (px)
                  </label>
                  <input
                    id="quadra-passo-x"
                    type="number"
                    min="0"
                    step="any"
                    value={formPassoX}
                    onChange={(e) => setFormPassoX(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-passo-y" className="block font-bold text-slate-700">
                    Passo Y (px)
                  </label>
                  <input
                    id="quadra-passo-y"
                    type="number"
                    min="0"
                    step="any"
                    value={formPassoY}
                    onChange={(e) => setFormPassoY(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-rotacao" className="block font-bold text-slate-700">
                    Rotação (°)
                  </label>
                  <input
                    id="quadra-rotacao"
                    type="number"
                    min="-360"
                    max="360"
                    step="any"
                    value={formRotacao}
                    onChange={(e) => setFormRotacao(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={salvando}
                  onClick={() => {
                    setModalEditarAberto(false);
                    setModalNovaQuadra(false);
                  }}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  {modalEditarAberto ? 'Aplicar Alterações' : 'Adicionar Quadra'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIGURAR TAMANHO REAL DO TERRENO (IGUAL À OLERICULTURA) */}
      {modalTerrenoAberto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-md rounded-3xl border border-emerald-950/10 bg-white p-6 sm:p-7 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#27633b]/10 text-[#27633b]">
                  <Ruler className="h-5 w-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Configurar Tamanho do Terreno
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar modal de terreno"
                onClick={() => setModalTerrenoAberto(false)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form noValidate onSubmit={aplicarTerrenoRascunho} className="mt-4 space-y-3.5 text-xs">
              {erroTerreno && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{erroTerreno}</span>
                </div>
              )}

              <div>
                <label htmlFor="terreno-nome" className="block font-bold text-slate-700">
                  Nome da Área / UEP
                </label>
                <input
                  id="terreno-nome"
                  type="text"
                  value={formTerrenoNome}
                  onChange={(e) => setFormTerrenoNome(e.target.value)}
                  placeholder="Ex: UEP Fruticultura - Pomar Experimental"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="terreno-largura" className="block font-bold text-slate-700">
                    Largura (m)
                  </label>
                  <input
                    id="terreno-largura"
                    type="number"
                    min="10"
                    max="200"
                    step="0.5"
                    value={formTerrenoLargura}
                    onChange={(e) => setFormTerrenoLargura(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="terreno-comprimento" className="block font-bold text-slate-700">
                    Comprimento (m)
                  </label>
                  <input
                    id="terreno-comprimento"
                    type="number"
                    min="10"
                    max="300"
                    step="0.5"
                    value={formTerrenoComprimento}
                    onChange={(e) => setFormTerrenoComprimento(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200/70 bg-[#f5f8f3] p-3 text-center">
                <span className="text-[11px] font-semibold text-slate-500 block">
                  Área Total Estimada
                </span>
                <span className="font-mono text-lg font-extrabold text-[#27633b]">
                  {Number.isFinite(Number(formTerrenoLargura)) &&
                  Number.isFinite(Number(formTerrenoComprimento))
                    ? `${Math.round(Number(formTerrenoLargura) * Number(formTerrenoComprimento))} m²`
                    : '—'}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalTerrenoAberto(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Aplicar Dimensões
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR EXCLUSÃO */}
      {quadraParaExcluir && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-sm rounded-3xl border border-red-100 bg-white p-6 shadow-2xl animate-in zoom-in-95 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-slate-900">
              Excluir {quadraParaExcluir.nome}?
            </h3>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              A quadra será removida do layout. Clique em <strong>Salvar</strong> no topo da página
              para confirmar a exclusão.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={salvando}
                onClick={() => setQuadraParaExcluir(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={confirmarExclusaoRascunho}
              >
                Sim, Excluir
              </Button>
            </div>
          </div>
        </div>
      )}

      <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
