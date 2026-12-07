import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
} from 'lucide-react';
import { Button } from '../../../../components/Button';
import {
  TipoFruteira,
  CORES_FRUTEIRAS,
  totalPlantas,
  isQuadraEquipamento,
  IMAGEM_LARGURA_PX,
  IMAGEM_ALTURA_PX,
} from '../../data/pomarData';
import {
  fruticulturaService,
  FruticulturaConflictError,
  quadraApiToLayoutCompat,
  quadraLayoutCompatToInput,
} from '../../../../services/fruticulturaService';
import { QuadraPomarLayoutCompat, TipoQuadraPomar } from '../../../../types/fruticultura';
import { ApiError } from '../../../../services/apiClient';
import { PomarMenu } from '../../components/PomarMenu';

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

interface PageErrorState {
  status?: number;
  message: string;
}

interface ActionAlertState {
  message: string;
  isVersionConflict?: boolean;
}

function resolverTipoQuadra(tipoFruteira: TipoFruteira): TipoQuadraPomar {
  if (tipoFruteira === 'equipamento') return 'equipamento';
  if (tipoFruteira === 'uva') return 'videira';
  return 'fruteira';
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
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestIdRef = useRef(0);
  const handledSearchParamsRef = useRef<string | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [quadras, setQuadras] = useState<QuadraPomarLayoutCompat[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<PageErrorState | null>(null);
  const [actionAlert, setActionAlert] = useState<ActionAlertState | null>(null);

  const [modoVisualizacao, setModoVisualizacao] = useState<'mapa2d' | 'tabela'>('mapa2d');
  const [quadraSelecionadaId, setQuadraSelecionadaId] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Modais
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [modalNovaQuadra, setModalNovaQuadra] = useState(false);
  const [quadraParaExcluir, setQuadraParaExcluir] = useState<QuadraPomarLayoutCompat | null>(null);

  // Drag & drop no SVG interativo
  const svgRef = useRef<SVGSVGElement>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dragStartRef = useRef<{ id: string; origemPx: { x: number; y: number } } | null>(null);

  // Formulário de Edição / Criação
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
  const [conflitoVersaoModal, setConflitoVersaoModal] = useState(false);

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

  const carregarQuadras = useCallback(async (opcoes?: { mostrarFeedback?: boolean }) => {
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setPageError(null);
    setActionAlert(null);

    try {
      const resposta = await fruticulturaService.listarQuadras();
      if (reqId !== requestIdRef.current) return;

      const mapeadas = resposta.map(quadraApiToLayoutCompat);
      setQuadras(mapeadas);
      setQuadraSelecionadaId((atual) => {
        if (atual && mapeadas.some((q) => q.id === atual)) return atual;
        return mapeadas[0]?.id ?? null;
      });
      if (opcoes?.mostrarFeedback) {
        exibirSucesso('Dados do pomar recarregados do servidor.');
      }
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setQuadras([]);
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
              : 'Não foi possível carregar as quadras do servidor.',
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [exibirSucesso]);

  useEffect(() => {
    void carregarQuadras();
  }, [carregarQuadras]);

  const quadraSelecionada = useMemo(() => {
    return quadras.find((q) => q.id === quadraSelecionadaId) || null;
  }, [quadras, quadraSelecionadaId]);

  const totalGeralPlantas = useMemo(() => {
    return quadras.reduce((acc, q) => acc + totalPlantas(q), 0);
  }, [quadras]);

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
    setConflitoVersaoModal(false);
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

  const salvarEdicao = async (e: React.FormEvent) => {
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
      setConflitoVersaoModal(false);
      return;
    }

    setSalvando(true);
    setErroForm(null);
    setConflitoVersaoModal(false);

    try {
      const payload = quadraLayoutCompatToInput({
        codigo: validacao.codigo,
        nome: validacao.nome,
        culturas: validacao.culturas,
        tipoFruteira: formTipo,
        tipo: resolverTipoQuadra(formTipo),
        origemPx: {
          x: Math.max(0, Math.round(quadraSelecionada.origemPx.x)),
          y: Math.max(0, Math.round(quadraSelecionada.origemPx.y)),
        },
        colunas: validacao.colunas,
        linhas: validacao.linhas,
        passoX: validacao.passoX,
        passoY: validacao.passoY,
        larguraPx: quadraSelecionada.larguraPx,
        alturaPx: quadraSelecionada.alturaPx,
        rotacaoGraus: validacao.rotacaoGraus,
        versao: quadraSelecionada.versao,
      });

      const atualizadaApi = await fruticulturaService.atualizarQuadra(
        quadraSelecionada.id,
        payload
      );
      const atualizada = quadraApiToLayoutCompat(atualizadaApi);

      setQuadras((antigas) =>
        antigas.map((q) => (q.id === atualizada.id ? atualizada : q))
      );
      setModalEditarAberto(false);
      setActionAlert(null);
      exibirSucesso(`Quadra ${atualizada.nome} atualizada com sucesso!`);
    } catch (err: unknown) {
      if (err instanceof FruticulturaConflictError && err.isVersionConflict) {
        setErroForm(err.message);
        setConflitoVersaoModal(true);
      } else if (err instanceof FruticulturaConflictError && err.isDuplicateCode) {
        setErroForm(err.message);
      } else {
        setErroForm(err instanceof Error ? err.message : 'Erro ao atualizar a quadra.');
      }
    } finally {
      setSalvando(false);
    }
  };

  const abrirModalNova = () => {
    setFormCodigo(`Q${quadras.length + 1}`);
    setFormNome(`Nova Quadra ${quadras.length + 1}`);
    setFormCulturas('Laranja');
    setFormTipo('citros');
    setFormColunas('6');
    setFormLinhas('4');
    setFormPassoX('25');
    setFormPassoY('25');
    setFormRotacao('0');
    setErroForm(null);
    setConflitoVersaoModal(false);
    setModalNovaQuadra(true);
  };

  const salvarNovaQuadra = async (e: React.FormEvent) => {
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

    setSalvando(true);
    setErroForm(null);

    try {
      const payload = quadraLayoutCompatToInput({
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
      });

      const novaApi = await fruticulturaService.criarQuadra(payload);
      const nova = quadraApiToLayoutCompat(novaApi);

      setQuadras((antigas) => [...antigas, nova]);
      setQuadraSelecionadaId(nova.id);
      setModalNovaQuadra(false);
      setActionAlert(null);
      exibirSucesso(`Quadra ${nova.nome} cadastrada com sucesso!`);
    } catch (err: unknown) {
      setErroForm(err instanceof Error ? err.message : 'Erro ao cadastrar quadra.');
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = async () => {
    if (!quadraParaExcluir || salvando) return;
    const alvo = quadraParaExcluir;

    setSalvando(true);
    setActionAlert(null);

    try {
      await fruticulturaService.removerQuadra(alvo.id);
      setQuadras((antigas) => {
        const restantes = antigas.filter((q) => q.id !== alvo.id);
        setQuadraSelecionadaId((atual) =>
          atual === alvo.id ? (restantes[0]?.id ?? null) : atual
        );
        return restantes;
      });
      setQuadraParaExcluir(null);
      exibirSucesso(`Quadra ${alvo.nome} removida com sucesso!`);
    } catch (err: unknown) {
      setQuadraParaExcluir(null);
      setActionAlert({
        message: err instanceof Error ? err.message : 'Não foi possível remover a quadra.',
      });
    } finally {
      setSalvando(false);
    }
  };

  // Drag & drop handlers para arrastar quadras pelo SVG da planta baixa
  const handleMouseDownQuadra = (e: React.MouseEvent, q: QuadraPomarLayoutCompat) => {
    e.stopPropagation();
    if (salvando) return;

    setQuadraSelecionadaId(q.id);
    setArrastandoId(q.id);
    dragStartRef.current = {
      id: q.id,
      origemPx: { x: q.origemPx.x, y: q.origemPx.y },
    };

    if (svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const scaleX = IMAGEM_LARGURA_PX / rect.width;
        const scaleY = IMAGEM_ALTURA_PX / rect.height;
        const mouseSvgX = (e.clientX - rect.left) * scaleX;
        const mouseSvgY = (e.clientY - rect.top) * scaleY;

        dragOffsetRef.current = {
          dx: mouseSvgX - q.origemPx.x,
          dy: mouseSvgY - q.origemPx.y,
        };
      }
    }
  };

  const handleMouseMoveSvg = (e: React.MouseEvent) => {
    if (!arrastandoId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = IMAGEM_LARGURA_PX / rect.width;
    const scaleY = IMAGEM_ALTURA_PX / rect.height;
    const mouseSvgX = (e.clientX - rect.left) * scaleX;
    const mouseSvgY = (e.clientY - rect.top) * scaleY;

    const novaOrigemX = Math.max(0, Math.round(mouseSvgX - dragOffsetRef.current.dx));
    const novaOrigemY = Math.max(0, Math.round(mouseSvgY - dragOffsetRef.current.dy));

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

  const handleMouseUpSvg = async () => {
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
    if (!mudouPosicao) return;

    setSalvando(true);
    setActionAlert(null);

    try {
      const payload = quadraLayoutCompatToInput({
        ...alvo,
        origemPx: {
          x: Math.max(0, Math.round(alvo.origemPx.x)),
          y: Math.max(0, Math.round(alvo.origemPx.y)),
        },
        versao: alvo.versao,
      });
      const atualizadaApi = await fruticulturaService.atualizarQuadra(alvo.id, payload);
      const atualizada = quadraApiToLayoutCompat(atualizadaApi);

      setQuadras((antigas) =>
        antigas.map((q) => (q.id === atualizada.id ? atualizada : q))
      );
      exibirSucesso(`Posição da quadra ${atualizada.nome} salva no servidor.`);
    } catch (err: unknown) {
      // Reverte imediatamente a posição visual se a persistência no backend falhar
      setQuadras((antigas) =>
        antigas.map((q) =>
          q.id === idArrastado
            ? { ...q, origemPx: { ...origemInicial.origemPx } }
            : q
        )
      );
      if (err instanceof FruticulturaConflictError && err.isVersionConflict) {
        setActionAlert({
          message: err.message,
          isVersionConflict: true,
        });
      } else {
        setActionAlert({
          message:
            err instanceof Error
              ? err.message
              : 'Falha ao salvar a nova posição da quadra. Posição revertida.',
        });
      }
    } finally {
      setSalvando(false);
    }
  };

  const recarregarDoModalConflito = async () => {
    setModalEditarAberto(false);
    setErroForm(null);
    setConflitoVersaoModal(false);
    await carregarQuadras({ mostrarFeedback: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f1e7] font-sans text-slate-800">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/10 bg-white/95 px-4 py-3 sm:px-6 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMenuOpen(true)}
              aria-label="Abrir menu de navegação do sistema"
              className="group flex h-10 items-center gap-2 rounded-xl bg-[#27633b] px-3.5 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition cursor-pointer"
              title="Menu do Sistema Terrarium"
            >
              <Menu className="h-4 w-4 transition group-hover:rotate-6" />
              <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-6 items-center rounded-md bg-[#27633b]/10 px-2 text-[11px] font-bold text-[#27633b]">
                  UEP Fruticultura
                </span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs font-semibold text-slate-500">Configuração & Gestão</span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Editor de Layout e Plantações do Pomar
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/fruticultura/professor/pomar')}
              leftIcon={<Compass className="h-4 w-4 text-[#27633b]" />}
            >
              <span>Ver Pomar 3D</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={abrirModalNova}
              disabled={isLoading || Boolean(pageError) || salvando}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              <span>Nova Quadra</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Alerta de Feedback */}
      {mensagemSucesso && (
        <div
          role="status"
          className="fixed top-16 right-6 z-50 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 shadow-xl animate-in fade-in slide-in-from-top-2"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{mensagemSucesso}</span>
        </div>
      )}

      {/* Alerta de erro/conflito em operações */}
      {actionAlert && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-4 sm:px-6">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 shadow-sm"
          >
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{actionAlert.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {actionAlert.isVersionConflict && (
                <button
                  type="button"
                  onClick={() => void carregarQuadras({ mostrarFeedback: true })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Recarregar do servidor</span>
                </button>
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
        </div>
      )}

      {/* Estados Globais de Carregamento e Erro */}
      {isLoading && (
        <main className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center p-6">
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-8 py-8 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <div>
              <p className="text-sm font-bold text-slate-800">Carregando layout do Pomar...</p>
              <p className="mt-1 text-xs text-slate-500">
                Sincronizando quadras persistidas com o servidor.
              </p>
            </div>
          </div>
        </main>
      )}

      {!isLoading && pageError && (
        <main className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center p-6">
          <div
            role="alert"
            className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm"
          >
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                pageError.status === 403
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {pageError.status === 403 ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <AlertCircle className="h-6 w-6" />
              )}
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              {pageError.status === 403
                ? 'Acesso negado à configuração do Pomar'
                : 'Não foi possível carregar o layout do Pomar'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">{pageError.message}</p>
            <div className="mt-5 flex justify-center">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void carregarQuadras()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        </main>
      )}

      {/* Main Content */}
      {!isLoading && !pageError && (
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:flex-row">
          {/* Lado Esquerdo: Canvas 2D da Planta Baixa e Controles */}
          <div className="flex flex-1 flex-col rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm">
            {/* Barra de Ações Superior do Canvas */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  onClick={() => setModoVisualizacao('mapa2d')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    modoVisualizacao === 'mapa2d'
                      ? 'bg-white text-[#27633b] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Planta Baixa (2D)</span>
                </button>
                <button
                  onClick={() => setModoVisualizacao('tabela')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    modoVisualizacao === 'tabela'
                      ? 'bg-white text-[#27633b] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Lista Detalhada ({quadras.length})</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => void carregarQuadras({ mostrarFeedback: true })}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                  title="Recarregar quadras persistidas do servidor"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                  <span>Recarregar do servidor</span>
                </button>
              </div>
            </div>

            {quadras.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#f9f8f4] p-10 text-center">
                <TreeDeciduous className="h-10 w-10 text-[#27633b]/70" />
                <h2 className="mt-3 text-sm font-bold text-slate-800">
                  Nenhuma quadra cadastrada no Pomar
                </h2>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Crie a primeira quadra do pomar ou recarregue os dados do servidor.
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void carregarQuadras({ mostrarFeedback: true })}
                    leftIcon={<RefreshCw className="h-4 w-4" />}
                  >
                    Recarregar do servidor
                  </Button>
                  <Button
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
              <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-[#f9f8f4] p-3 select-none">
                <div className="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-xl bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-slate-600 shadow-sm backdrop-blur-md">
                  <Move className="h-3.5 w-3.5 text-[#27633b]" />
                  <span>Arraste as quadras para reposicionar e salvar no servidor</span>
                </div>

                <svg
                  ref={svgRef}
                  data-testid="pomar-layout-svg"
                  viewBox={`0 0 ${IMAGEM_LARGURA_PX} ${IMAGEM_ALTURA_PX}`}
                  className="w-full h-auto max-h-[620px] rounded-xl cursor-crosshair"
                  onMouseMove={handleMouseMoveSvg}
                  onMouseUp={() => void handleMouseUpSvg()}
                  onMouseLeave={() => void handleMouseUpSvg()}
                >
                  {/* Linhas de Grade Suave */}
                  <defs>
                    <pattern id="gridPomar" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e6dec8" strokeWidth="0.8" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#gridPomar)" />

                  {/* Renderização das Quadras e Parcelas */}
                  {quadras.map((q) => {
                    const isSelecionada = q.id === quadraSelecionadaId;
                    const cor = CORES_FRUTEIRAS[q.tipoFruteira].label;
                    const larguraTotalPx = (q.colunas - 1) * q.passoX + q.larguraPx;
                    const alturaTotalPx = (q.linhas - 1) * q.passoY + q.alturaPx;

                    return (
                      <g
                        key={q.id}
                        data-testid={`quadra-svg-${q.id}`}
                        transform={`translate(${q.origemPx.x}, ${q.origemPx.y}) rotate(${q.rotacaoGraus})`}
                        onMouseDown={(e) => handleMouseDownQuadra(e, q)}
                        className="cursor-move transition-transform"
                      >
                        <rect
                          x={-4}
                          y={-4}
                          width={larguraTotalPx + 8}
                          height={alturaTotalPx + 8}
                          rx={6}
                          fill={isSelecionada ? 'rgba(46, 125, 50, 0.12)' : 'rgba(255, 255, 255, 0.6)'}
                          stroke={isSelecionada ? '#2e7d32' : '#cbd5e1'}
                          strokeWidth={isSelecionada ? 2.5 : 1}
                          strokeDasharray={isSelecionada ? '4 2' : 'none'}
                        />

                        {isQuadraEquipamento(q) ? (
                          <rect
                            x={0}
                            y={0}
                            width={q.larguraPx}
                            height={q.alturaPx}
                            rx={4}
                            fill="#94a3b8"
                            stroke="#64748b"
                            strokeWidth={1.5}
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
                                rx={3}
                                fill={cor}
                                fillOpacity={0.85}
                                stroke="#ffffff"
                                strokeWidth={0.8}
                              />
                            ))
                          )
                        )}

                        <text
                          x={larguraTotalPx / 2}
                          y={alturaTotalPx / 2 + 4}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="bold"
                          fill="#0f172a"
                          className="pointer-events-none select-none"
                          style={{
                            paintOrder: 'stroke',
                            stroke: '#ffffff',
                            strokeWidth: 3,
                            strokeLinecap: 'butt',
                            strokeLinejoin: 'miter',
                          }}
                        >
                          {q.nome}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              /* Visualização em Lista / Tabela */
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-[10px] tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Cód</th>
                      <th className="px-4 py-3">Quadra / Cultura</th>
                      <th className="px-4 py-3">Culturas</th>
                      <th className="px-4 py-3 text-center">Grade (Col x Lin)</th>
                      <th className="px-4 py-3 text-center">Plantas</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {quadras.map((q) => (
                      <tr
                        key={q.id}
                        onClick={() => selecionarQuadra(q)}
                        className={`cursor-pointer transition hover:bg-emerald-50/40 ${
                          q.id === quadraSelecionadaId ? 'bg-emerald-50/80 font-semibold' : ''
                        }`}
                      >
                        <td className="px-4 py-3 font-mono font-bold text-[#27633b]">{q.codigo}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: CORES_FRUTEIRAS[q.tipoFruteira].label }}
                            />
                            <span>{q.nome}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{q.culturas.join(', ')}</td>
                        <td className="px-4 py-3 text-center text-slate-500 font-mono">
                          {q.colunas} × {q.linhas}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-slate-800">
                          {totalPlantas(q)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                abrirModalEditar(q);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 transition"
                              title="Editar quadra"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setQuadraParaExcluir(q);
                              }}
                              className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 transition"
                              title="Excluir quadra"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Rodapé informativo */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Total de <strong>{quadras.length}</strong> quadras cadastradas •{' '}
                <strong>{totalGeralPlantas}</strong> plantas no pomar
              </span>
              <span className="text-[11px] text-slate-400">
                Persistido no servidor e sincronizado com o mapa 3D
              </span>
            </div>
          </div>

          {/* Lado Direito: Inspector / Painel de Detalhes da Quadra */}
          <div className="w-full lg:w-96 flex flex-col gap-4">
            <div className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-400">
                Inspetor da Quadra
              </h2>

              {quadraSelecionada ? (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 min-w-10 px-2 items-center justify-center rounded-xl bg-[#27633b] font-mono text-sm font-bold text-white shadow-sm">
                        {quadraSelecionada.codigo}
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-slate-900 leading-tight">
                          {quadraSelecionada.nome}
                        </h3>
                        <p className="text-xs text-emerald-800 font-medium">
                          {quadraSelecionada.culturas.join(', ')}
                        </p>
                      </div>
                    </div>

                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: CORES_FRUTEIRAS[quadraSelecionada.tipoFruteira].copa }}
                      title={quadraSelecionada.tipoFruteira}
                    />
                  </div>

                  {/* Métricas da Quadra */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        Total de Plantas
                      </span>
                      <p className="text-lg font-black text-slate-900 mt-0.5">
                        {totalPlantas(quadraSelecionada)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {quadraSelecionada.colunas} cols × {quadraSelecionada.linhas} lin
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        Espaçamento
                      </span>
                      <p className="text-lg font-black text-emerald-800 mt-0.5">
                        {quadraSelecionada.passoX} × {quadraSelecionada.passoY}
                      </p>
                      <p className="text-[11px] text-slate-500">passo (px) / grade</p>
                    </div>

                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        Posição (X, Y)
                      </span>
                      <p className="text-xs font-mono font-bold text-slate-800 mt-1">
                        {quadraSelecionada.origemPx.x}, {quadraSelecionada.origemPx.y}
                      </p>
                      <p className="text-[10px] text-slate-400">canto superior esquerdo</p>
                    </div>

                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        Rotação
                      </span>
                      <p className="text-xs font-mono font-bold text-slate-800 mt-1">
                        {quadraSelecionada.rotacaoGraus}°
                      </p>
                      <p className="text-[10px] text-slate-400">ângulo de alinhamento</p>
                    </div>
                  </div>

                  {/* Ações da Quadra */}
                  <div className="pt-2 flex flex-col gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full justify-center"
                      disabled={salvando}
                      onClick={() => abrirModalEditar(quadraSelecionada)}
                      leftIcon={<Edit2 className="h-4 w-4" />}
                    >
                      Editar Plantações & Geometria
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-center text-red-600 border-red-200 hover:bg-red-50"
                      disabled={salvando}
                      onClick={() => setQuadraParaExcluir(quadraSelecionada)}
                      leftIcon={<Trash2 className="h-4 w-4 text-red-500" />}
                    >
                      Excluir Quadra
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  Selecione uma quadra no mapa ou na lista para editar suas propriedades.
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* MODAL: EDITAR / CRIAR QUADRA */}
      {(modalEditarAberto || modalNovaQuadra) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-lg rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#27633b]">
                  <TreeDeciduous className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {modalEditarAberto ? `Editar ${formNome}` : 'Cadastrar Nova Quadra no Pomar'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => {
                  setModalEditarAberto(false);
                  setModalNovaQuadra(false);
                  setConflitoVersaoModal(false);
                }}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={(e) => void (modalEditarAberto ? salvarEdicao(e) : salvarNovaQuadra(e))}
              className="mt-4 space-y-3.5 text-xs"
            >
              {erroForm && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-700"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{erroForm}</span>
                  </div>
                  {conflitoVersaoModal && (
                    <div>
                      <button
                        type="button"
                        onClick={() => void recarregarDoModalConflito()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Recarregar dados do servidor</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quadra-codigo" className="font-semibold text-slate-600">
                    Código
                  </label>
                  <input
                    id="quadra-codigo"
                    type="text"
                    value={formCodigo}
                    onChange={(e) => setFormCodigo(e.target.value)}
                    placeholder="Ex: BA, GO1, UV"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold uppercase focus:border-[#27633b] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-tipo" className="font-semibold text-slate-600">
                    Espécie Frutífera
                  </label>
                  <select
                    id="quadra-tipo"
                    value={formTipo}
                    onChange={(e) => setFormTipo(e.target.value as TipoFruteira)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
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
                <label htmlFor="quadra-nome" className="font-semibold text-slate-600">
                  Nome da Quadra / Bloco
                </label>
                <input
                  id="quadra-nome"
                  type="text"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  placeholder="Ex: Goiaba Paluma • Bloco Norte"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="quadra-culturas" className="font-semibold text-slate-600">
                  Culturas Plantadas (separadas por vírgula)
                </label>
                <input
                  id="quadra-culturas"
                  type="text"
                  value={formCulturas}
                  onChange={(e) => setFormCulturas(e.target.value)}
                  placeholder="Ex: Laranja, Limão, Caju"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="quadra-colunas" className="font-semibold text-slate-600">
                    Colunas (por linha)
                  </label>
                  <input
                    id="quadra-colunas"
                    type="number"
                    min="1"
                    max="200"
                    value={formColunas}
                    onChange={(e) => setFormColunas(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-linhas" className="font-semibold text-slate-600">
                    Linhas (fileiras)
                  </label>
                  <input
                    id="quadra-linhas"
                    type="number"
                    min="1"
                    max="200"
                    value={formLinhas}
                    onChange={(e) => setFormLinhas(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="quadra-passo-x" className="font-semibold text-slate-600">
                    Passo X (px)
                  </label>
                  <input
                    id="quadra-passo-x"
                    type="number"
                    min="0"
                    step="any"
                    value={formPassoX}
                    onChange={(e) => setFormPassoX(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-passo-y" className="font-semibold text-slate-600">
                    Passo Y (px)
                  </label>
                  <input
                    id="quadra-passo-y"
                    type="number"
                    min="0"
                    step="any"
                    value={formPassoY}
                    onChange={(e) => setFormPassoY(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="quadra-rotacao" className="font-semibold text-slate-600">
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
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={salvando}
                  onClick={() => {
                    setModalEditarAberto(false);
                    setModalNovaQuadra(false);
                    setConflitoVersaoModal(false);
                  }}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={salvando}>
                  {modalEditarAberto ? 'Salvar Alterações' : 'Cadastrar Quadra'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR EXCLUSÃO */}
      {quadraParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl border border-red-100 bg-white p-6 shadow-2xl animate-in zoom-in-95 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">
              Excluir {quadraParaExcluir.nome}?
            </h3>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              Tem certeza que deseja remover esta quadra do pomar? Essa ação removerá o canteiro e suas árvores do mapa 3D.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={salvando}
                onClick={() => setQuadraParaExcluir(null)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={salvando}
                className="bg-red-600 hover:bg-red-700 text-white"
                onClick={() => void confirmarExclusao()}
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
