import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Settings,
  Plus,
  Trash2,
  Copy,
  RotateCw,
  Search,
  Compass,
  Layers,
  CheckCircle2,
  AlertCircle,
  X,
  Move,
  Menu,
  List,
  RefreshCw,
  Save,
  Sparkles,
  Ruler,
  ShieldAlert,
  Undo2,
} from 'lucide-react';
import { Button } from '../../../../components/Button';
import { TerrariumMenu } from '../../components/TerrariumMenu';
import { TerrariumIcons } from '../../components/layoutIcons';
import { CanteiroData, TipoSetor } from '../../data/horticulturaData';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import {
  canteiroLayoutService,
  DimensoesTerreno,
  TERRENO_ORIGEM_X,
  TERRENO_ORIGEM_Z,
  gerarProximoCodigoDisponivel,
  isTipoInfraestrutura,
  normalizarRotacaoRad,
} from '../../../../services/canteiroLayoutService';

const DRAFT_ID_PREFIX = 'draft-';

function isDraftId(id: string): boolean {
  return id.startsWith(DRAFT_ID_PREFIX);
}

function canteiroAlterado(atual: CanteiroData, original: CanteiroData): boolean {
  return (
    atual.codigo.trim().toUpperCase() !== original.codigo.trim().toUpperCase() ||
    atual.nome.trim() !== original.nome.trim() ||
    atual.tipo !== original.tipo ||
    (atual.setor || '').trim() !== (original.setor || '').trim() ||
    Number(atual.posicao.x) !== Number(original.posicao.x) ||
    Number(atual.posicao.z) !== Number(original.posicao.z) ||
    Number(atual.posicao.largura) !== Number(original.posicao.largura) ||
    Number(atual.posicao.comprimento) !== Number(original.posicao.comprimento) ||
    normalizarRotacaoRad(atual.posicao.rotacao) !== normalizarRotacaoRad(original.posicao.rotacao)
  );
}

function terrenoAlterado(
  atual: DimensoesTerreno | null,
  original: DimensoesTerreno | null,
): boolean {
  if (!atual || !original) return false;
  return (
    Number(atual.largura) !== Number(original.largura) ||
    Number(atual.comprimento) !== Number(original.comprimento) ||
    (atual.nomeArea || '').trim() !== (original.nomeArea || '').trim()
  );
}

export const ConfiguracoesLayoutPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const podeEditarLayout =
    user?.role?.toUpperCase() === 'PROFESSOR' &&
    user?.uep === 'olericultura';

  const [canteirosServidor, setCanteirosServidor] = useState<CanteiroData[]>([]);
  const [terrenoServidor, setTerrenoServidor] = useState<DimensoesTerreno | null>(null);
  const [canteiros, setCanteiros] = useState<CanteiroData[]>([]);
  const [dimensoesTerreno, setDimensoesTerreno] = useState<DimensoesTerreno | null>(null);
  const draftCounterRef = useRef(0);
  const [carregando, setCarregando] = useState<boolean>(podeEditarLayout);
  const [salvando, setSalvando] = useState<boolean>(false);
  const [acessoBloqueado, setAcessoBloqueado] = useState<string | null>(
    podeEditarLayout
      ? null
      : 'Somente professores ativos vinculados à UEP Olericultura podem editar o layout e o terreno.',
  );
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [erroOperacao, setErroOperacao] = useState<string | null>(null);
  const [conflitoVersao, setConflitoVersao] = useState<boolean>(false);

  const [modoVisualizacao, setModoVisualizacao] = useState<'mapa2d' | 'tabela'>('mapa2d');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [busca, setBusca] = useState('');
  const [canteiroSelecionadoId, setCanteiroSelecionadoId] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);

  // Estados de Modais
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [canteiroParaExcluir, setCanteiroParaExcluir] = useState<CanteiroData | null>(null);
  const [modalTerrenoAberto, setModalTerrenoAberto] = useState(false);

  // Formulário de Dimensões Reais do Terreno
  const [formTerrenoLargura, setFormTerrenoLargura] = useState('');
  const [formTerrenoComprimento, setFormTerrenoComprimento] = useState('');
  const [formTerrenoNome, setFormTerrenoNome] = useState('');
  const [erroTerreno, setErroTerreno] = useState<string | null>(null);

  // Estados de Drag & Drop no SVG
  const svgRef = useRef<SVGSVGElement>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dz: number }>({ dx: 0, dz: 0 });

  // Formulário de Edição de Layout do Canteiro
  const [formCodigo, setFormCodigo] = useState('');
  const [formNome, setFormNome] = useState('');
  const [formTipo, setFormTipo] = useState<TipoSetor>('hortalica');
  const [formSetor, setFormSetor] = useState('Hortaliças Folhosas');
  const [formLargura, setFormLargura] = useState('5.2');
  const [formComprimento, setFormComprimento] = useState('1.6');
  const [erroForm, setErroForm] = useState<string | null>(null);

  const exibirFeedback = useCallback((msg: string) => {
    setMensagemSucesso(msg);
    setErroOperacao(null);
    setConflitoVersao(false);
  }, []);

  useEffect(() => {
    if (!mensagemSucesso) return;
    const timer = setTimeout(() => setMensagemSucesso(null), 4000);
    return () => clearTimeout(timer);
  }, [mensagemSucesso]);

  const carregarDoServidor = useCallback(async () => {
    if (!podeEditarLayout) {
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErroCarga(null);
    setErroOperacao(null);
    setConflitoVersao(false);
    try {
      const [lista, terreno] = await Promise.all([
        canteiroLayoutService.listarCanteiros(),
        canteiroLayoutService.obterDimensoesTerreno(),
      ]);
      setCanteirosServidor(lista);
      setTerrenoServidor(terreno);
      setCanteiros(lista);
      setDimensoesTerreno(terreno);
      setAcessoBloqueado(null);
      setCanteiroSelecionadoId((atual) =>
        atual && lista.some((c) => c.id === atual) ? atual : lista[0]?.id ?? null,
      );
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 403) {
        setAcessoBloqueado(
          err.message ||
            'Acesso negado: somente professores ativos vinculados à UEP Olericultura podem gerenciar o layout.',
        );
      } else {
        setErroCarga(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar o layout dos canteiros do servidor.',
        );
      }
    } finally {
      setCarregando(false);
    }
  }, [podeEditarLayout]);

  useEffect(() => {
    void carregarDoServidor();
  }, [carregarDoServidor]);

  const tratarErroMutacao = useCallback(
    (err: unknown, destino?: (msg: string) => void) => {
      if (err instanceof ApiError) {
        if (err.status === 403) {
          setAcessoBloqueado(
            err.message ||
              'Acesso negado: somente professores ativos vinculados à UEP Olericultura podem editar o layout.',
          );
          return;
        }
        if (err.status === 409) {
          if (err.code === 'CONFLITO_VERSAO') {
            setConflitoVersao(true);
            const msg =
              'O layout foi alterado em outra sessão. Recarregue os dados do servidor antes de salvar novamente.';
            setErroOperacao(msg);
            destino?.(msg);
            return;
          }
          const msg = err.message || 'Já existe um canteiro ativo com o código informado.';
          setErroOperacao(msg);
          destino?.(msg);
          return;
        }
        if (err.status === 404) {
          const msg = 'Este canteiro não existe mais ou já foi desativado. Recarregue o layout.';
          setErroOperacao(msg);
          setConflitoVersao(true);
          destino?.(msg);
          return;
        }
      }
      const msg = err instanceof Error ? err.message : 'Falha ao persistir a alteração no servidor.';
      setErroOperacao(msg);
      destino?.(msg);
    },
    [],
  );

  const canteiroSelecionado = useMemo(() => {
    return canteiros.find((c) => c.id === canteiroSelecionadoId) || null;
  }, [canteiros, canteiroSelecionadoId]);

  const alteracoesPendentes = useMemo(() => {
    const mapaServidor = new Map(canteirosServidor.map((c) => [c.id, c]));
    const idsAtuais = new Set(canteiros.map((c) => c.id));

    const paraExcluir = canteirosServidor.filter((orig) => !idsAtuais.has(orig.id));
    const paraCriar = canteiros.filter((c) => isDraftId(c.id));
    const paraAtualizar = canteiros.filter((c) => {
      const orig = mapaServidor.get(c.id);
      return Boolean(orig && canteiroAlterado(c, orig));
    });
    const terrenoModificado = terrenoAlterado(dimensoesTerreno, terrenoServidor);
    const total =
      paraExcluir.length + paraCriar.length + paraAtualizar.length + (terrenoModificado ? 1 : 0);

    return {
      paraExcluir,
      paraCriar,
      paraAtualizar,
      terrenoModificado,
      total,
    };
  }, [canteiros, canteirosServidor, dimensoesTerreno, terrenoServidor]);

  const temAlteracoesPendentes = alteracoesPendentes.total > 0;

  useEffect(() => {
    if (!temAlteracoesPendentes) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [temAlteracoesPendentes]);

  const origemX = dimensoesTerreno?.origemX ?? TERRENO_ORIGEM_X;
  const origemZ = dimensoesTerreno?.origemZ ?? TERRENO_ORIGEM_Z;
  const larguraTerreno = dimensoesTerreno?.largura ?? 32;
  const comprimentoTerreno = dimensoesTerreno?.comprimento ?? 60;

  const areaTotalTerreno = useMemo(
    () => Number((larguraTerreno * comprimentoTerreno).toFixed(1)),
    [larguraTerreno, comprimentoTerreno],
  );

  const areaTotalCultivada = useMemo(() => {
    const soma = canteiros.reduce(
      (acc, c) => acc + (c.areaM2 || c.posicao.largura * c.posicao.comprimento),
      0,
    );
    return Number(soma.toFixed(1));
  }, [canteiros]);

  const percentualOcupado = useMemo(() => {
    if (areaTotalTerreno <= 0) return 0;
    return Math.min(100, Number(((areaTotalCultivada / areaTotalTerreno) * 100).toFixed(1)));
  }, [areaTotalCultivada, areaTotalTerreno]);

  const viewBoxX = useMemo(() => origemX - 2.0, [origemX]);
  const viewBoxWidth = useMemo(() => larguraTerreno + 4.0, [larguraTerreno]);
  const viewBoxZ = useMemo(() => origemZ - 3.0, [origemZ]);
  const viewBoxHeight = useMemo(() => comprimentoTerreno + 6.0, [comprimentoTerreno]);

  const atualizarItemEmEstado = useCallback((atualizado: CanteiroData) => {
    setCanteiros((prev) => prev.map((c) => (c.id === atualizado.id ? atualizado : c)));
  }, []);

  const handleSalvarTerreno = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dimensoesTerreno || salvando) return;
    setErroTerreno(null);

    const l = parseFloat(formTerrenoLargura.replace(',', '.'));
    const c = parseFloat(formTerrenoComprimento.replace(',', '.'));

    if (Number.isNaN(l) || l < 10 || l > 200) {
      setErroTerreno('A largura real do terreno deve estar entre 10m e 200m.');
      return;
    }
    if (Number.isNaN(c) || c < 10 || c > 300) {
      setErroTerreno('O comprimento real do terreno deve estar entre 10m e 300m.');
      return;
    }

    const larguraAjustada = Number(l.toFixed(2));
    const comprimentoAjustado = Number(c.toFixed(2));
    setDimensoesTerreno({
      ...dimensoesTerreno,
      nomeArea: formTerrenoNome.trim() || dimensoesTerreno.nomeArea || 'UEP Olericultura',
      largura: larguraAjustada,
      comprimento: comprimentoAjustado,
      areaTotalM2: Number((larguraAjustada * comprimentoAjustado).toFixed(2)),
    });
    setModalTerrenoAberto(false);
    exibirFeedback(
      `Dimensões do terreno ajustadas para ${larguraAjustada}m × ${comprimentoAjustado}m. Clique em Salvar para confirmar.`,
    );
  };

  // Converte coordenadas do ponteiro (mouse/touch) para metros no plano SVG (X, Z)
  const converterParaCoordenadasMetros = useCallback(
    (clientX: number, clientY: number) => {
      if (!svgRef.current) return { x: 0, z: 0 };

      if (
        typeof svgRef.current.getScreenCTM === 'function' &&
        typeof svgRef.current.createSVGPoint === 'function'
      ) {
        const ctm = svgRef.current.getScreenCTM();
        if (ctm) {
          const pt = svgRef.current.createSVGPoint();
          pt.x = clientX;
          pt.y = clientY;
          const svgPoint = pt.matrixTransform(ctm.inverse());
          return {
            x: Number(svgPoint.x.toFixed(2)),
            z: Number(svgPoint.y.toFixed(2)),
          };
        }
      }

      const rect = svgRef.current.getBoundingClientRect();
      const ratioX = (clientX - rect.left) / rect.width;
      const ratioZ = (clientY - rect.top) / rect.height;

      const x = viewBoxX + ratioX * viewBoxWidth;
      const z = viewBoxZ + ratioZ * viewBoxHeight;

      return {
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
      };
    },
    [viewBoxX, viewBoxWidth, viewBoxZ, viewBoxHeight],
  );

  // Início do arraste
  const handlePointerDownCanteiro = (e: React.PointerEvent, canteiro: CanteiroData) => {
    if (salvando || isTipoInfraestrutura(canteiro.tipo)) {
      setCanteiroSelecionadoId(canteiro.id);
      return;
    }

    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);

    const coords = converterParaCoordenadasMetros(e.clientX, e.clientY);
    dragOffsetRef.current = {
      dx: canteiro.posicao.x - coords.x,
      dz: canteiro.posicao.z - coords.z,
    };

    setArrastandoId(canteiro.id);
    setCanteiroSelecionadoId(canteiro.id);
  };

  // Movimento de arraste com snap e restrição dinâmica aos limites reais do terreno
  const handlePointerMoveSvg = (e: React.PointerEvent) => {
    if (!arrastandoId) return;

    const coords = converterParaCoordenadasMetros(e.clientX, e.clientY);
    const novoXRaw = coords.x + dragOffsetRef.current.dx;
    const novoZRaw = coords.z + dragOffsetRef.current.dz;

    const snapX = Math.round(novoXRaw * 2) / 2;
    const snapZ = Math.round(novoZRaw * 2) / 2;

    const alvo = canteiros.find((c) => c.id === arrastandoId);
    const rad = alvo?.posicao.rotacao ?? 0;
    const w = alvo?.posicao.largura ?? 1;
    const l = alvo?.posicao.comprimento ?? 1;
    const halfX = (w * Math.abs(Math.cos(rad)) + l * Math.abs(Math.sin(rad))) / 2;
    const halfZ = (w * Math.abs(Math.sin(rad)) + l * Math.abs(Math.cos(rad))) / 2;

    const xMin = origemX + halfX;
    const xMax = origemX + larguraTerreno - halfX;
    const zMin = origemZ + halfZ;
    const zMax = origemZ + comprimentoTerreno - halfZ;

    const xClamped = Number(Math.max(xMin, Math.min(xMax, snapX)).toFixed(2));
    const zClamped = Number(Math.max(zMin, Math.min(zMax, snapZ)).toFixed(2));

    setCanteiros((prev) =>
      prev.map((c) =>
        c.id === arrastandoId
          ? {
              ...c,
              posicao: {
                ...c.posicao,
                x: xClamped,
                z: zClamped,
              },
            }
          : c,
      ),
    );
  };

  // Fim do arraste (mantém alteração em rascunho até clicar em Salvar)
  const handlePointerUpSvg = () => {
    if (!arrastandoId) return;
    setArrastandoId(null);
  };

  const handleAdicionarCanteiroFacil = () => {
    if (salvando || !dimensoesTerreno) return;
    const hortalicas = canteiros.filter((c) => c.tipo === 'hortalica');
    const ultimo = [...hortalicas].sort((a, b) => b.posicao.z - a.posicao.z)[0];
    const novoCodigo = gerarProximoCodigoDisponivel(ultimo?.codigo || 'C00', canteiros);

    const larguraPadrao = 5.2;
    const comprimentoPadrao = 1.6;
    const xBase = ultimo ? ultimo.posicao.x : origemX + larguraTerreno / 2;
    const zDesejado = ultimo ? Number((ultimo.posicao.z + 3.0).toFixed(2)) : origemZ + 10;

    const posX = Number(
      Math.max(
        origemX + larguraPadrao / 2,
        Math.min(origemX + larguraTerreno - larguraPadrao / 2, xBase),
      ).toFixed(2),
    );
    const posZ = Number(
      Math.max(
        origemZ + comprimentoPadrao / 2,
        Math.min(origemZ + comprimentoTerreno - comprimentoPadrao / 2, zDesejado),
      ).toFixed(2),
    );

    draftCounterRef.current += 1;
    const novoRascunho: CanteiroData = {
      id: `${DRAFT_ID_PREFIX}${Date.now()}-${draftCounterRef.current}`,
      codigo: novoCodigo,
      nome: `Canteiro ${novoCodigo}`,
      setor: 'Hortaliças Folhosas',
      tipo: 'hortalica',
      cultura: 'Vazio',
      variedade: '',
      status: 'preparacao',
      statusLabel: 'Vazio',
      statusColor: '#64748b',
      dataPlantio: '',
      diasPlantio: 0,
      diasPrevistosColheita: 0,
      umidadeSolo: 0,
      temperaturaSolo: '—',
      phSolo: 0,
      areaM2: Number((larguraPadrao * comprimentoPadrao).toFixed(2)),
      irrigacao: '',
      adubacao: '',
      turmaResponsavel: '',
      professorResponsavel: '',
      estudanteLider: '',
      observacoes: '',
      tarefasPendentes: [],
      versao: 0,
      posicao: {
        x: posX,
        z: posZ,
        largura: larguraPadrao,
        comprimento: comprimentoPadrao,
        rotacao: 0,
      },
    };

    setCanteiros((prev) => [...prev, novoRascunho]);
    setCanteiroSelecionadoId(novoRascunho.id);
    exibirFeedback(`Novo canteiro ${novoCodigo} adicionado! Arraste-o e clique em Salvar para confirmar.`);
  };

  const handleDuplicarSelecionado = () => {
    if (!canteiroSelecionado || salvando || isTipoInfraestrutura(canteiroSelecionado.tipo)) return;

    const halfW = canteiroSelecionado.posicao.largura / 2;
    const halfL = canteiroSelecionado.posicao.comprimento / 2;
    const maxX = origemX + larguraTerreno - halfW;
    const minX = origemX + halfW;
    const maxZ = origemZ + comprimentoTerreno - halfL;
    const minZ = origemZ + halfL;
    const dx =
      canteiroSelecionado.posicao.x + 2.8 <= maxX
        ? 2.8
        : canteiroSelecionado.posicao.x - 2.8 >= minX
          ? -2.8
          : 0;
    const dz = dx === 0 ? 2.5 : 0;

    const posX = Number(Math.max(minX, Math.min(maxX, canteiroSelecionado.posicao.x + dx)).toFixed(2));
    const posZ = Number(Math.max(minZ, Math.min(maxZ, canteiroSelecionado.posicao.z + dz)).toFixed(2));
    const proximoCodigo = gerarProximoCodigoDisponivel(canteiroSelecionado.codigo, canteiros);

    draftCounterRef.current += 1;
    const duplicadoRascunho: CanteiroData = {
      ...canteiroSelecionado,
      id: `${DRAFT_ID_PREFIX}${Date.now()}-${draftCounterRef.current}`,
      codigo: proximoCodigo,
      nome: `Canteiro ${proximoCodigo}`,
      cultura: 'Vazio',
      variedade: '',
      status: 'preparacao',
      statusLabel: 'Vazio',
      statusColor: '#64748b',
      dataPlantio: '',
      diasPlantio: 0,
      diasPrevistosColheita: 0,
      turmaResponsavel: '',
      estudanteLider: '',
      responsaveis: [],
      versao: 0,
      posicao: {
        ...canteiroSelecionado.posicao,
        x: posX,
        z: posZ,
      },
    };

    setCanteiros((prev) => [...prev, duplicadoRascunho]);
    setCanteiroSelecionadoId(duplicadoRascunho.id);
    exibirFeedback(`Canteiro ${proximoCodigo} duplicado! Clique em Salvar para confirmar.`);
  };

  const handleGirar90Graus = () => {
    if (!canteiroSelecionado || salvando) return;
    const novoRad = normalizarRotacaoRad((canteiroSelecionado.posicao.rotacao || 0) + Math.PI / 2);
    const atualizado: CanteiroData = {
      ...canteiroSelecionado,
      posicao: {
        ...canteiroSelecionado.posicao,
        rotacao: novoRad,
      },
    };
    atualizarItemEmEstado(atualizado);
    const graus = Math.round((novoRad * 180) / Math.PI) % 360;
    exibirFeedback(`Canteiro ${atualizado.codigo} girado para ${graus}°. Clique em Salvar para confirmar.`);
  };

  const abrirModalEditarDetalhes = (c: CanteiroData) => {
    setCanteiroSelecionadoId(c.id);
    setFormCodigo(c.codigo);
    setFormNome(c.nome);
    setFormTipo(c.tipo);
    setFormSetor(c.setor || '');
    setFormLargura(c.posicao.largura.toString());
    setFormComprimento(c.posicao.comprimento.toString());
    setErroForm(null);
    setModalEditarAberto(true);
  };

  const handleSalvarDetalhes = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canteiroSelecionado || salvando) return;
    setErroForm(null);

    const codigoLimpo = formCodigo.trim().toUpperCase();
    if (!codigoLimpo) {
      setErroForm('Informe um código para o canteiro.');
      return;
    }
    const codigoDuplicado = canteiros.some(
      (c) => c.id !== canteiroSelecionado.id && c.codigo.trim().toUpperCase() === codigoLimpo,
    );
    if (codigoDuplicado) {
      setErroForm(`Já existe um canteiro ativo com o código ${codigoLimpo}.`);
      return;
    }

    const largura = parseFloat(formLargura.replace(',', '.'));
    const comprimento = parseFloat(formComprimento.replace(',', '.'));
    if (Number.isNaN(largura) || largura < 0.5 || largura > 50) {
      setErroForm('A largura do canteiro deve estar entre 0,50 m e 50,00 m.');
      return;
    }
    if (Number.isNaN(comprimento) || comprimento < 0.5 || comprimento > 100) {
      setErroForm('O comprimento do canteiro deve estar entre 0,50 m e 100,00 m.');
      return;
    }

    const larguraFinal = Number(largura.toFixed(2));
    const comprimentoFinal = Number(comprimento.toFixed(2));
    const atualizado: CanteiroData = {
      ...canteiroSelecionado,
      codigo: codigoLimpo,
      nome: formNome.trim() || `Canteiro ${codigoLimpo}`,
      tipo: isTipoInfraestrutura(canteiroSelecionado.tipo) ? canteiroSelecionado.tipo : formTipo,
      setor: formSetor.trim() || (isTipoInfraestrutura(canteiroSelecionado.tipo) ? 'Apoio UEP' : 'Sem setor'),
      areaM2: Number((larguraFinal * comprimentoFinal).toFixed(2)),
      posicao: {
        ...canteiroSelecionado.posicao,
        largura: larguraFinal,
        comprimento: comprimentoFinal,
      },
    };

    atualizarItemEmEstado(atualizado);
    setModalEditarAberto(false);
    exibirFeedback(`Alterações do canteiro ${atualizado.codigo} aplicadas. Clique em Salvar para confirmar.`);
  };

  const handleExcluirConfirmado = (alvo: CanteiroData) => {
    if (salvando) return;
    setCanteiros((prev) => {
      const restantes = prev.filter((c) => c.id !== alvo.id);
      setCanteiroSelecionadoId((atual) => (atual === alvo.id ? restantes[0]?.id ?? null : atual));
      return restantes;
    });
    setCanteiroParaExcluir(null);
    if (isDraftId(alvo.id)) {
      exibirFeedback(`Canteiro ${alvo.codigo} removido do rascunho.`);
    } else {
      exibirFeedback(`Canteiro ${alvo.codigo} marcado para exclusão. Clique em Salvar para confirmar.`);
    }
  };

  const handleDescartarAlteracoes = () => {
    if (salvando || !temAlteracoesPendentes) return;
    setCanteiros(canteirosServidor);
    setDimensoesTerreno(terrenoServidor);
    setCanteiroSelecionadoId((atual) =>
      atual && canteirosServidor.some((c) => c.id === atual)
        ? atual
        : canteirosServidor[0]?.id ?? null,
    );
    setErroOperacao(null);
    setConflitoVersao(false);
    exibirFeedback('Alterações descartadas.');
  };

  const handleSalvarTudo = async () => {
    if (salvando || carregando) return;
    if (!temAlteracoesPendentes) {
      exibirFeedback('Nenhuma alteração pendente.');
      return;
    }

    setSalvando(true);
    setErroOperacao(null);
    setConflitoVersao(false);

    let servidorAtual = [...canteirosServidor];
    let listaAtual = [...canteiros];
    let terrenoSrvAtual = terrenoServidor;
    let terrenoLocalAtual = dimensoesTerreno;
    let selecionadoAtual = canteiroSelecionadoId;

    const sincronizarEstados = () => {
      setCanteirosServidor(servidorAtual);
      setCanteiros(listaAtual);
      setTerrenoServidor(terrenoSrvAtual);
      setDimensoesTerreno(terrenoLocalAtual);
      setCanteiroSelecionadoId(selecionadoAtual);
    };

    try {
      // 1. Desativar canteiros removidos primeiro (libera códigos únicos antes de edições/criações)
      for (const alvo of alteracoesPendentes.paraExcluir) {
        await canteiroLayoutService.removerCanteiro(alvo.id, alvo.versao ?? 0);
        servidorAtual = servidorAtual.filter((c) => c.id !== alvo.id);
      }

      // 2. Atualizar dimensões do terreno, se modificadas
      if (alteracoesPendentes.terrenoModificado && terrenoLocalAtual && terrenoSrvAtual) {
        const novoTerreno = await canteiroLayoutService.atualizarDimensoesTerreno({
          nomeArea: terrenoLocalAtual.nomeArea?.trim() || terrenoSrvAtual.nomeArea || 'UEP Olericultura',
          largura: Number(terrenoLocalAtual.largura.toFixed(2)),
          comprimento: Number(terrenoLocalAtual.comprimento.toFixed(2)),
          espacamentoGrade: terrenoLocalAtual.espacamentoGrade ?? 0.5,
          tipoFormato: terrenoLocalAtual.tipoFormato ?? 'retangular',
          versao: terrenoSrvAtual.versao,
        });
        terrenoSrvAtual = novoTerreno;
        terrenoLocalAtual = novoTerreno;
      }

      // 3. Atualizar canteiros existentes modificados
      for (const item of alteracoesPendentes.paraAtualizar) {
        const orig = servidorAtual.find((c) => c.id === item.id);
        const atualizado = await canteiroLayoutService.atualizarCanteiro(item.id, {
          codigo: item.codigo,
          nome: item.nome,
          tipo: item.tipo,
          setor: item.setor || null,
          posicao: item.posicao,
          versao: orig?.versao ?? item.versao ?? 0,
        });
        servidorAtual = servidorAtual.map((c) => (c.id === atualizado.id ? atualizado : c));
        listaAtual = listaAtual.map((c) => (c.id === atualizado.id ? atualizado : c));
      }

      // 4. Criar novos canteiros adicionados ou duplicados
      for (const novo of alteracoesPendentes.paraCriar) {
        const criado = await canteiroLayoutService.adicionarCanteiro({
          codigo: novo.codigo,
          nome: novo.nome,
          tipo: novo.tipo,
          setor: novo.setor || null,
          posicao: novo.posicao,
        });
        servidorAtual = [...servidorAtual, criado];
        listaAtual = listaAtual.map((c) => (c.id === novo.id ? criado : c));
        if (selecionadoAtual === novo.id) {
          selecionadoAtual = criado.id;
        }
      }

      sincronizarEstados();
      exibirFeedback('Alterações salvas com sucesso!');
    } catch (err: unknown) {
      sincronizarEstados();
      tratarErroMutacao(err);
    } finally {
      setSalvando(false);
    }
  };

  const canteirosFiltrados = useMemo(() => {
    if (!busca.trim()) return canteiros;
    const termo = busca.toLowerCase().trim();
    return canteiros.filter(
      (c) =>
        c.codigo.toLowerCase().includes(termo) ||
        c.nome.toLowerCase().includes(termo) ||
        c.cultura.toLowerCase().includes(termo) ||
        c.setor.toLowerCase().includes(termo),
    );
  }, [canteiros, busca]);

  if (acessoBloqueado) {
    return (
      <div className="min-h-screen bg-[#f5f8f3] text-slate-800 font-sans">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-emerald-950/10 bg-white/95 px-4 backdrop-blur-md sm:px-6 shadow-xs">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu do sistema"
            className="group flex h-10 items-center gap-2 rounded-2xl bg-[#27633b] px-3.5 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] transition cursor-pointer"
          >
            <Menu className="h-4 w-4" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>
          <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/mapa')}>
            Voltar ao Mapa
          </Button>
        </header>

        <main className="mx-auto max-w-2xl p-6 sm:p-10">
          <div
            role="alert"
            className="rounded-3xl border border-amber-300 bg-white p-8 shadow-sm text-center space-y-4"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Edição de Layout Restrita à UEP Olericultura
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{acessoBloqueado}</p>
            <div className="pt-2">
              <Button type="button" variant="primary" size="md" onClick={() => navigate('/mapa')}>
                Voltar ao Mapa da UEP
              </Button>
            </div>
          </div>
        </main>
        <TerrariumMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 font-sans pb-12 select-none">
      {/* Top Header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-emerald-950/10 bg-white/95 px-4 backdrop-blur-md sm:px-6 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu do sistema"
            className="group flex h-10 items-center gap-2 rounded-2xl bg-[#27633b] px-3.5 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition cursor-pointer"
            title="Menu do Sistema Terrarium"
          >
            <Menu className="h-4 w-4 transition group-hover:rotate-6" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-slate-900 text-lg">
                Editor Visual de Layout 3D
              </h1>
              <span className="rounded-full bg-[#27633b]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#27633b]">
                Planta Baixa Interativa
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Alternador de Modo: Mapa 2D vs Tabela */}
          <div className="hidden sm:flex items-center rounded-2xl bg-slate-100 p-1 border border-slate-200">
            <button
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

          {temAlteracoesPendentes && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDescartarAlteracoes}
              disabled={carregando || salvando}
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
            disabled={carregando || salvando || !temAlteracoesPendentes}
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
            onClick={handleAdicionarCanteiroFacil}
            disabled={carregando || salvando || !dimensoesTerreno}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Adicionar Canteiro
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
        {erroOperacao && (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900 flex flex-wrap items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
              <span>{erroOperacao}</span>
            </div>
            {conflitoVersao && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void carregarDoServidor()}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Recarregar layout atual
              </Button>
            )}
          </div>
        )}

        {carregando ? (
          <div
            role="status"
            className="rounded-3xl border border-stone-200 bg-white p-14 text-center shadow-sm"
          >
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="mt-3 text-sm font-semibold text-slate-600">
              Carregando layout dos canteiros do servidor...
            </p>
          </div>
        ) : erroCarga ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white p-10 text-center shadow-sm space-y-3"
          >
            <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
            <p className="text-sm font-bold text-red-900">{erroCarga}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void carregarDoServidor()}>
              Tentar novamente
            </Button>
          </div>
        ) : modoVisualizacao === 'mapa2d' ? (
          /* ======================================================== */
          /* MODO STUDIO 2D: MAPA INTEGRADO À PÁGINA + PAINEL VERDE   */
          /* ======================================================== */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* ÁREA DO MAPA 2D INTEGRADA DIRETAMENTE NO FUNDO DA PÁGINA */}
            <div className="lg:col-span-8 flex flex-col">
              {/* Barra superior de instruções e terreno direto sobre o fundo da página */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#225430]/15 text-xs">
                <div className="flex items-center gap-2 text-[#1f4229]">
                  <Move className="h-4 w-4 text-[#27633b] shrink-0" />
                  <span className="font-medium">
                    Clique em um canteiro e <strong>arraste</strong> para reposicioná-lo na grade
                  </span>
                </div>

                {dimensoesTerreno && (
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={() => {
                      setFormTerrenoLargura(dimensoesTerreno.largura.toString());
                      setFormTerrenoComprimento(dimensoesTerreno.comprimento.toString());
                      setFormTerrenoNome(dimensoesTerreno.nomeArea || '');
                      setErroTerreno(null);
                      setModalTerrenoAberto(true);
                    }}
                    aria-label="Configurar tamanho real do terreno"
                    className="inline-flex items-center gap-2 rounded-full bg-[#225430]/10 px-3.5 py-1.5 text-xs font-bold text-[#1b4426] hover:bg-[#225430]/15 transition cursor-pointer disabled:opacity-50"
                    title="Configurar dimensões reais do terreno"
                  >
                    <Ruler className="h-3.5 w-3.5 text-[#225430]" />
                    <span>
                      Terreno: {dimensoesTerreno.largura}m &times; {dimensoesTerreno.comprimento}m (
                      {areaTotalTerreno} m&sup2;)
                    </span>
                    <span className="text-[10px] uppercase font-extrabold tracking-wider text-[#225430] underline underline-offset-2 ml-0.5">
                      Editar
                    </span>
                  </button>
                )}
              </div>

              {/* Viewport SVG diretamente integrado ao fundo da página (sem card externo) */}
              <div className="relative mt-4 w-full h-[640px] cursor-crosshair">
                <div className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center z-10">
                  <span className="rounded-full bg-[#225430] px-4 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f5f8f3] shadow-sm flex items-center gap-2">
                    <span>&darr;</span>
                    <span>Entrada Principal</span>
                  </span>
                </div>

                <svg
                  ref={svgRef}
                  viewBox={`${viewBoxX} ${viewBoxZ} ${viewBoxWidth} ${viewBoxHeight}`}
                  className="w-full h-full"
                  onPointerMove={handlePointerMoveSvg}
                  onPointerUp={handlePointerUpSvg}
                >
                  <defs>
                    <pattern id="grid-1m" width="1" height="1" patternUnits="userSpaceOnUse">
                      <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#d5e2cd" strokeWidth="0.04" />
                    </pattern>
                    <pattern id="grid-5m" width="5" height="5" patternUnits="userSpaceOnUse">
                      <rect width="5" height="5" fill="url(#grid-1m)" />
                      <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#b9cfad" strokeWidth="0.1" />
                    </pattern>
                  </defs>

                  <rect
                    x={viewBoxX}
                    y={viewBoxZ}
                    width={viewBoxWidth}
                    height={viewBoxHeight}
                    fill="#f5f8f3"
                  />

                  <rect
                    x={origemX}
                    y={origemZ}
                    width={larguraTerreno}
                    height={comprimentoTerreno}
                    rx="1.5"
                    fill="url(#grid-5m)"
                    stroke="#225430"
                    strokeWidth="0.32"
                    strokeDasharray="1.2 0.8"
                  />

                  <text
                    x={origemX + larguraTerreno / 2}
                    y={origemZ - 0.9}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#225430"
                    fontSize="0.9"
                    fontWeight="bold"
                  >
                    Largura Real do Terreno: {larguraTerreno}m
                  </text>

                  <rect
                    x="-0.8"
                    y={origemZ + 1}
                    width="1.6"
                    height={Math.max(20, comprimentoTerreno - 3)}
                    fill="#ded7c5"
                    opacity="0.85"
                    rx="0.3"
                  />

                  {canteiros.map((canteiro) => {
                    const isSelecionado = canteiro.id === canteiroSelecionadoId;
                    const isArrastando = canteiro.id === arrastandoId;
                    const isInfra = isTipoInfraestrutura(canteiro.tipo);

                    const { x, z, largura, comprimento, rotacao } = canteiro.posicao;
                    const rectX = x - largura / 2;
                    const rectZ = z - comprimento / 2;
                    const graus = Math.round(((rotacao || 0) * 180) / Math.PI);

                    return (
                      <g
                        key={canteiro.id}
                        transform={`rotate(${graus}, ${x}, ${z})`}
                        onPointerDown={(e) => handlePointerDownCanteiro(e, canteiro)}
                        className={`transition-opacity ${
                          isInfra ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                        }`}
                      >
                        <rect
                          x={rectX}
                          y={rectZ}
                          width={largura}
                          height={comprimento}
                          rx={0.25}
                          fill={isInfra ? '#475569' : isSelecionado ? '#225430' : '#654321'}
                          stroke={isSelecionado ? '#8eb841' : isInfra ? '#334155' : '#452a15'}
                          strokeWidth={isSelecionado ? 0.35 : 0.12}
                          opacity={isArrastando ? 0.85 : 1}
                          filter={
                            isSelecionado ? 'drop-shadow(0px 0px 0.5px rgba(142,184,65,0.85))' : undefined
                          }
                        />

                        {!isInfra && (
                          <rect
                            x={rectX + 0.15}
                            y={rectZ + 0.15}
                            width={Math.max(0.1, largura - 0.3)}
                            height={Math.max(0.1, comprimento - 0.3)}
                            rx={0.15}
                            fill={isSelecionado ? '#1b4a2c' : '#2a1d15'}
                          />
                        )}

                        <text
                          x={x}
                          y={z}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#ffffff"
                          fontSize={isInfra ? '0.9' : '0.8'}
                          fontWeight="bold"
                          fontFamily="monospace"
                          pointerEvents="none"
                        >
                          {canteiro.codigo}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Legenda limpa diretamente sobre o fundo da página */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 pt-3 border-t border-[#225430]/15">
                <div className="flex flex-wrap items-center gap-5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#654321]" />
                    <span>Canteiros de Cultivo</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#225430] ring-2 ring-[#8eb841]" />
                    <span>Canteiro Selecionado</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#475569]" />
                    <span>Apoio / Infraestrutura</span>
                  </div>
                </div>

                <div className="text-[11px] text-slate-500">
                  Total renderizado: <strong className="text-[#1f4229]">{canteiros.length} elementos</strong>
                </div>
              </div>
            </div>

            {/* PAINEL LATERAL VERDE (ORGÂNICO, CLEAN, SEM SUB-CARDS INTERNOS) */}
            <aside className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#255934] to-[#1b4326] p-6 sm:p-7 text-[#f7f6f0] shadow-xl shadow-[#1b4326]/20 lg:sticky lg:top-22">
              {canteiroSelecionado ? (
                <div className="space-y-6">
                  {/* Cabeçalho do elemento selecionado */}
                  <div className="border-b border-white/15 pb-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-lg bg-[#9ec24b] px-3 py-1 font-mono text-xs font-black tracking-wide text-[#14331d]">
                        {canteiroSelecionado.codigo}
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#d7e6b7]">
                        {canteiroSelecionado.statusLabel}
                      </span>
                    </div>

                    <h3 className="mt-3 text-xl font-extrabold tracking-tight text-white">
                      {canteiroSelecionado.nome}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-[#d7e6b7]/90">
                      {canteiroSelecionado.cultura} &bull; Versão{' '}
                      <strong className="text-white">v{canteiroSelecionado.versao ?? 0}</strong>
                    </p>
                  </div>

                  {/* Coordenadas 3D diretamente sobre o card verde (sem sub-cards) */}
                  <div className="border-b border-white/15 pb-5 space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-[#d7e6b7] flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#9ec24b]" />
                      Coordenadas 3D Automáticas
                    </span>

                    <div className="grid grid-cols-2 gap-6 pt-1">
                      <div>
                        <span className="text-[11px] text-white/65 block">Posição X (Leste-Oeste)</span>
                        <span className="mt-0.5 block font-mono text-2xl font-extrabold text-white">
                          {canteiroSelecionado.posicao.x} <span className="text-sm font-semibold text-white/70">m</span>
                        </span>
                      </div>
                      <div className="border-l border-white/15 pl-5">
                        <span className="text-[11px] text-white/65 block">Posição Z (Norte-Sul)</span>
                        <span className="mt-0.5 block font-mono text-2xl font-extrabold text-white">
                          {canteiroSelecionado.posicao.z} <span className="text-sm font-semibold text-white/70">m</span>
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Arraste diretamente no mapa para reposicionar e clique em Salvar para confirmar.
                    </p>
                  </div>

                  {/* Ações limpas */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={handleGirar90Graus}
                        title="Girar o canteiro em 90 graus"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition cursor-pointer disabled:opacity-40"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        <span>Girar 90°</span>
                      </button>

                      <button
                        type="button"
                        disabled={salvando || isTipoInfraestrutura(canteiroSelecionado.tipo)}
                        onClick={handleDuplicarSelecionado}
                        title="Duplicar canteiro ao lado"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Duplicar</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() => abrirModalEditarDetalhes(canteiroSelecionado)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#9ec24b] px-4 py-2.5 text-xs font-extrabold text-[#14331d] hover:bg-[#b0d45e] transition cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>

                    {!isTipoInfraestrutura(canteiroSelecionado.tipo) && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => setCanteiroParaExcluir(canteiroSelecionado)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-300/40 bg-red-500/20 px-4 py-2.5 text-xs font-bold text-red-100 hover:bg-red-500/35 transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Excluir Canteiro</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-white/70">
                  <Compass className="mx-auto h-12 w-12 text-[#9ec24b]/80" />
                  <p className="mt-3 text-xs font-semibold">
                    Clique em um canteiro no mapa para inspecionar e editar
                  </p>
                </div>
              )}
            </aside>
          </div>
        ) : (
          /* ======================================================== */
          /* MODO LISTA / TABELA DETALHADA */
          /* ======================================================== */
          <div className="space-y-4">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por código, nome, cultura..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#27633b] focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {canteirosFiltrados.map((c) => (
                <div
                  key={c.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-300 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold bg-[#27633b] text-white px-2.5 py-1 rounded-xl">
                        {c.codigo}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">{c.setor}</span>
                    </div>

                    <h4 className="mt-3 text-sm font-bold text-slate-900">{c.nome}</h4>
                    <p className="text-xs text-emerald-800 font-semibold">{c.cultura}</p>

                    <div className="mt-3 rounded-2xl bg-stone-50 p-2.5 text-[11px] space-y-1 text-slate-600">
                      <div>
                        Dimensões:{' '}
                        <strong>
                          {c.posicao.largura}m &times; {c.posicao.comprimento}m ({c.areaM2}m²)
                        </strong>
                      </div>
                      <div>
                        Coordenadas:{' '}
                        <strong>
                          X={c.posicao.x}m, Z={c.posicao.z}m
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    {!isTipoInfraestrutura(c.tipo) ? (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={salvando}
                        onClick={() => setCanteiroParaExcluir(c)}
                        leftIcon={<TerrariumIcons.Excluir className="h-3.5 w-3.5" />}
                        title={`Excluir canteiro ${c.codigo}`}
                      >
                        Excluir
                      </Button>
                    ) : (
                      <div />
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setCanteiroSelecionadoId(c.id);
                          setModoVisualizacao('mapa2d');
                        }}
                        leftIcon={<TerrariumIcons.VerNoMapa className="h-3.5 w-3.5" />}
                      >
                        Ver no Mapa
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={salvando}
                        onClick={() => abrirModalEditarDetalhes(c)}
                        leftIcon={<TerrariumIcons.Editar className="h-3.5 w-3.5" />}
                      >
                        Editar
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Modal: Editar Propriedades de Layout do Canteiro */}
      {modalEditarAberto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-7 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                Editar Layout do Canteiro {formCodigo}
              </h3>
              <button
                type="button"
                onClick={() => setModalEditarAberto(false)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarDetalhes} className="mt-4 space-y-3.5">
              {erroForm && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{erroForm}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Código</label>
                  <input
                    type="text"
                    required
                    value={formCodigo}
                    onChange={(e) => setFormCodigo(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-bold uppercase focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Nome</label>
                  <input
                    type="text"
                    value={formNome}
                    onChange={(e) => setFormNome(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {!isTipoInfraestrutura(canteiroSelecionado?.tipo) && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Tipo</label>
                    <select
                      value={formTipo}
                      onChange={(e) => setFormTipo(e.target.value as TipoSetor)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden bg-white"
                    >
                      <option value="hortalica">Hortaliça</option>
                      <option value="medicinal">Plantas Medicinais</option>
                    </select>
                  </div>
                )}
                <div className={isTipoInfraestrutura(canteiroSelecionado?.tipo) ? 'col-span-2' : ''}>
                  <label className="block text-xs font-bold text-slate-700">Setor</label>
                  <input
                    type="text"
                    value={formSetor}
                    onChange={(e) => setFormSetor(e.target.value)}
                    placeholder="Ex: Hortaliças Folhosas"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Largura (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="50"
                    value={formLargura}
                    onChange={(e) => setFormLargura(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-bold focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Comprimento (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="100"
                    value={formComprimento}
                    onChange={(e) => setFormComprimento(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-bold focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Os dados de cultivo, turma e avaliações permanecem preservados na Ficha de Campo do canteiro.
              </p>

              <div className="flex gap-2 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={salvando}
                  onClick={() => setModalEditarAberto(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="md" fullWidth>
                  Aplicar
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmar Desativação Lógica de Canteiro */}
      {canteiroParaExcluir && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-7 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
              <Trash2 className="h-7 w-7" />
            </div>

            <h3 className="mt-4 text-xl font-extrabold text-slate-900">
              Excluir Canteiro {canteiroParaExcluir.codigo}?
            </h3>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              O canteiro <strong>{canteiroParaExcluir.nome}</strong> será desativado e deixará de
              aparecer no mapa 3D. Fichas de campo, responsáveis e histórico continuam preservados.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row gap-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                fullWidth
                disabled={salvando}
                onClick={() => setCanteiroParaExcluir(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                fullWidth
                onClick={() => handleExcluirConfirmado(canteiroParaExcluir)}
              >
                Sim, Excluir
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Editar Dimensões Reais do Terreno */}
      {modalTerrenoAberto && dimensoesTerreno && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-[#27633b]">
                  <Ruler className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Dimensões Reais do Terreno
                  </h3>
                  <p className="text-xs text-slate-400">
                    Ajuste o tamanho físico do terreno para refletir o espaço real da UEP
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalTerrenoAberto(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {erroTerreno && (
              <div
                role="alert"
                className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{erroTerreno}</span>
              </div>
            )}

            <form onSubmit={handleSalvarTerreno} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Nome / Identificação da Área
                </label>
                <input
                  type="text"
                  value={formTerrenoNome}
                  onChange={(e) => setFormTerrenoNome(e.target.value)}
                  placeholder="Ex: UEP Vegetais - Olericultura & Plantas Medicinais"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#27633b] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Largura Real (Eixo X em metros)
                  </label>
                  <div className="relative mt-1">
                    <input
                      type="number"
                      step="0.5"
                      min="10"
                      max="200"
                      value={formTerrenoLargura}
                      onChange={(e) => setFormTerrenoLargura(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-8 text-xs font-semibold focus:border-[#27633b] focus:outline-hidden"
                      required
                    />
                    <span className="absolute right-3 top-2 text-xs text-slate-400 font-bold">
                      m
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">Ex: 32m (leste a oeste)</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Comprimento Real (Eixo Z em metros)
                  </label>
                  <div className="relative mt-1">
                    <input
                      type="number"
                      step="0.5"
                      min="10"
                      max="300"
                      value={formTerrenoComprimento}
                      onChange={(e) => setFormTerrenoComprimento(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-8 text-xs font-semibold focus:border-[#27633b] focus:outline-hidden"
                      required
                    />
                    <span className="absolute right-3 top-2 text-xs text-slate-400 font-bold">
                      m
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">Ex: 60m (norte ao sul)</span>
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-50/60 p-4 border border-emerald-900/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-950">
                  <span>Área Total Calculada:</span>
                  <span className="text-sm font-extrabold text-[#27633b]">
                    {(
                      (parseFloat(formTerrenoLargura.replace(',', '.')) || 0) *
                      (parseFloat(formTerrenoComprimento.replace(',', '.')) || 0)
                    ).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}{' '}
                    m²
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-900/10 text-[11px] text-slate-600">
                  <div>
                    <span className="text-slate-400">Canteiros Atuais:</span>{' '}
                    <strong>{canteiros.length} elementos</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Área Ocupada:</span>{' '}
                    <strong>
                      {areaTotalCultivada} m² ({percentualOcupado}%)
                    </strong>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={salvando}
                  onClick={() => setModalTerrenoAberto(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="md" fullWidth>
                  Aplicar Medidas
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Menu Lateral do Sistema */}
      <TerrariumMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
