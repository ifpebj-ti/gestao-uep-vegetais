import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  Compass,
  Layers,
  Eye,
  RotateCcw,
  Apple,
  TreeDeciduous,
  ExternalLink,
  Wrench,
  Boxes,
  Edit3,
  AlertCircle,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { PomarMap, PomarMapRef } from '../components/PomarMap';
import { PomarMenu } from '../components/PomarMenu';
import {
  CORES_FRUTEIRAS,
  totalPlantas,
  isQuadraEquipamento,
} from '../data/pomarData';
import {
  fruticulturaService,
  quadraApiToLayoutCompat,
} from '../../../services/fruticulturaService';
import { QuadraPomarLayoutCompat, TerrenoPomarApi } from '../../../types/fruticultura';
import { ApiError } from '../../../services/apiClient';
import { APP_CONFIG } from '../../../config/constants';
import { useAuth } from '../../../contexts/AuthContext';
import { identifyRoleByEmail } from '../../auth/utils/roleIdentifier';

interface PomarErrorState {
  status?: number;
  message: string;
}

export const PomarPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const mapRef = useRef<PomarMapRef>(null);
  const requestIdRef = useRef(0);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [quadras, setQuadras] = useState<QuadraPomarLayoutCompat[]>([]);
  const [terreno, setTerreno] = useState<TerrenoPomarApi | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<PomarErrorState | null>(null);
  const [selectedQuadraId, setSelectedQuadraId] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<'isometric' | 'topdown' | 'ground'>('isometric');

  const role = user ? identifyRoleByEmail(user.email, user.role) : 'ALUNO';
  const isAluno = role === 'ALUNO';
  const isProfessor = role === 'PROFESSOR';

  const selectedQuadra = useMemo(
    () => quadras.find((q) => q.id === selectedQuadraId) ?? null,
    [quadras, selectedQuadraId]
  );

  const carregarQuadras = useCallback(async (opcoes?: { silencioso?: boolean }) => {
    const reqId = ++requestIdRef.current;
    if (!opcoes?.silencioso) {
      setIsLoading(true);
    }
    setErrorState(null);

    try {
      const [respostaQuadras, respostaTerreno] = await Promise.all([
        fruticulturaService.listarQuadras(),
        fruticulturaService.obterTerreno().catch((err: unknown) => {
          if (err instanceof ApiError && err.status === 403) {
            throw err;
          }
          return null;
        }),
      ]);
      if (reqId !== requestIdRef.current) return;

      const mapeadas = respostaQuadras.map(quadraApiToLayoutCompat);
      setQuadras(mapeadas);
      setTerreno(respostaTerreno);
      setSelectedQuadraId((atual) =>
        atual && mapeadas.some((q) => q.id === atual) ? atual : null
      );
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setQuadras([]);
      setTerreno(null);
      setSelectedQuadraId(null);

      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          status: 403,
          message:
            err.message ||
            'Você não possui permissão ou vínculo ativo para visualizar este Pomar.',
        });
      } else {
        setErrorState({
          status: err instanceof ApiError ? err.status : undefined,
          message:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar as quadras do Pomar.',
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void carregarQuadras();
    const handleFocus = () => {
      void carregarQuadras({ silencioso: true });
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      requestIdRef.current++;
      window.removeEventListener('focus', handleFocus);
    };
  }, [carregarQuadras]);

  const handleCameraPreset = (preset: 'isometric' | 'topdown' | 'ground' | 'reset') => {
    if (preset !== 'reset') setActivePreset(preset);
    mapRef.current?.setCameraPreset(preset);
  };

  const presetClass = (preset: string) =>
    `flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
      activePreset === preset ? 'bg-[#27633b] text-white shadow-sm' : 'text-slate-700 hover:bg-emerald-50'
    }`;

  const totalGeral = quadras.reduce((acc, q) => acc + totalPlantas(q), 0);
  const hasQuadras = !isLoading && !errorState && quadras.length > 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f5f8f3] font-sans">
      {/* 1. CABEÇALHO */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between p-4 sm:p-6">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu de navegação do sistema"
            className="group flex h-12 items-center gap-2.5 rounded-2xl bg-[#27633b] px-4 text-white shadow-xl shadow-[#27633b]/25 transition-all duration-200 hover:bg-[#1a4428] hover:scale-105 active:scale-95 cursor-pointer"
            title="Menu do Sistema Terrarium"
          >
            <Menu className="h-5 w-5 transition group-hover:rotate-6" />
            <span className="hidden text-xs font-bold tracking-wider uppercase sm:inline">Menu</span>
          </button>

          {isProfessor && hasQuadras && (
            <button
              type="button"
              onClick={() => navigate('/fruticultura/professor/configuracoes')}
              className="hidden sm:inline-flex h-12 items-center gap-2 rounded-2xl border border-emerald-950/15 bg-white/95 px-4 text-xs font-bold text-[#27633b] shadow-lg backdrop-blur-md transition hover:bg-emerald-50 cursor-pointer"
              title="Abrir Editor de Layout 2D do Pomar"
            >
              <Edit3 className="h-4 w-4" />
              <span>Editor de Layout 2D</span>
            </button>
          )}
        </div>

        <div className="pointer-events-auto flex flex-col items-end">
          <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-950/10 bg-white/95 px-4 py-2 shadow-xl backdrop-blur-md">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#27633b] text-[#d7e6b7] shadow-sm">
              <Apple className="h-4 w-4" />
            </div>
            <div className="text-right">
              <h1 className="text-xl font-bold tracking-tight text-[#27633b] font-brand sm:text-2xl leading-none">
                {APP_CONFIG.name}
              </h1>
              <p className="text-[10px] font-semibold text-emerald-900/75 tracking-wide uppercase mt-0.5">
                UEP Fruticultura • IFPE
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* ESTADOS DE CARREGAMENTO, ERRO, 403 E VAZIO */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="flex h-full w-full items-center justify-center p-6"
        >
          <div className="flex flex-col items-center gap-4 rounded-3xl border border-emerald-900/10 bg-white/95 px-8 py-7 text-center shadow-xl">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <div>
              <p className="text-sm font-bold text-slate-800">Carregando dados do Pomar...</p>
              <p className="mt-1 text-xs text-slate-500">
                Consultando quadras persistidas no servidor.
              </p>
            </div>
          </div>
        </div>
      )}

      {!isLoading && errorState && (
        <div
          role="alert"
          className="flex h-full w-full items-center justify-center p-6"
        >
          <div className="w-full max-w-md rounded-3xl border border-red-200 bg-white/95 p-6 text-center shadow-xl">
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                errorState.status === 403
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {errorState.status === 403 ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <AlertCircle className="h-6 w-6" />
              )}
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              {errorState.status === 403
                ? 'Acesso não autorizado ao Pomar'
                : 'Não foi possível carregar o Pomar'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {errorState.message}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void carregarQuadras()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#27633b] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#1a4428] transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Tentar novamente</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!isLoading && !errorState && quadras.length === 0 && (
        <div className="flex h-full w-full items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl border border-emerald-900/10 bg-white/95 p-6 text-center shadow-xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#27633b]">
              <TreeDeciduous className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              {isAluno
                ? 'Nenhuma quadra vinculada à sua conta'
                : 'Nenhuma quadra cadastrada no Pomar'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              {isAluno
                ? 'Solicite ao docente responsável a vinculação a uma quadra da UEP Fruticultura.'
                : 'Cadastre uma nova quadra no editor de layout para iniciar o mapeamento 3D.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void carregarQuadras()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Atualizar</span>
              </button>
              {isAluno && (
                <button
                  type="button"
                  onClick={() => navigate('/fruticultura/aluno/turmas')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#27633b] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#1a4428] transition cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Ir para Minhas Turmas</span>
                </button>
              )}
              {isProfessor && (
                <button
                  type="button"
                  onClick={() => navigate('/fruticultura/professor/configuracoes')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#27633b] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#1a4428] transition cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Configurar Quadras</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. BARRA DE CÂMERA + 3. CANVAS 3D + 4. RESUMO */}
      {hasQuadras && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-4 sm:top-6 z-20 flex justify-center px-4">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-emerald-900/10 bg-white/90 p-1.5 shadow-xl backdrop-blur-md">
              <button
                onClick={() => handleCameraPreset('topdown')}
                className={presetClass('topdown')}
                title="Visualização 2D em Planta Baixa"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Planta Baixa (2D)</span>
              </button>
              <button
                onClick={() => handleCameraPreset('isometric')}
                className={presetClass('isometric')}
                title="Visualização Isométrica Tridimensional"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>3D Isométrica</span>
              </button>
              <button
                onClick={() => handleCameraPreset('ground')}
                className={presetClass('ground')}
                title="Visão no Nível do Solo"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Nível do Solo</span>
              </button>
              <div className="h-4 w-px bg-slate-200" />
              <button
                onClick={() => handleCameraPreset('reset')}
                className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 transition"
                title="Resetar Câmera"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Resetar</span>
              </button>
            </div>
          </div>

          <PomarMap
            ref={mapRef}
            selectedQuadraId={selectedQuadra?.id || null}
            onSelectQuadra={(q) => setSelectedQuadraId(q?.id ?? null)}
            quadras={quadras}
            terreno={terreno}
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-start px-4 sm:px-6">
            <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-emerald-900/10 bg-white/90 px-3.5 py-2 shadow-xl backdrop-blur-md text-xs text-slate-600 font-medium">
              <TreeDeciduous className="h-3.5 w-3.5 text-[#27633b]" />
              <span>
                {quadras.filter((q) => q.tipo !== 'equipamento').length} quadras • {totalGeral} plantas
              </span>
            </div>
          </div>
        </>
      )}

      {/* 5. CARD DA QUADRA SELECIONADA (PADRONIZADO COM O MAPA 3D DA OLERICULTURA) */}
      {selectedQuadra && (
        <aside
          role="complementary"
          aria-label={`Detalhes da quadra ${selectedQuadra.nome}`}
          className="pointer-events-auto absolute bottom-4 right-4 z-30 w-full max-w-sm sm:max-w-md rounded-3xl border border-emerald-900/15 bg-white/95 p-5 shadow-2xl backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-6"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 min-w-10 px-2 items-center justify-center rounded-2xl bg-[#27633b] font-mono text-sm font-bold text-white shadow-md">
                {selectedQuadra.codigo}
              </span>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                  {selectedQuadra.nome}
                </h3>
                <p className="text-xs font-semibold text-emerald-800">
                  {selectedQuadra.culturas.join(', ')}
                </p>
              </div>
            </div>
            <button
              onClick={() => setSelectedQuadraId(null)}
              aria-label="Fechar painel de detalhes da quadra"
              className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-3.5 text-xs">
            {isQuadraEquipamento(selectedQuadra) ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-2 text-slate-700 font-bold">
                    <Boxes className="h-4 w-4 text-[#27633b]" />
                    <span>Depósito Central de Materiais</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                    Setor de armazenamento de ferramentas de poda, colheita, insumos agrícolas,
                    adubos e equipamentos de proteção da UEP Fruticultura.
                  </p>
                </div>

                {isProfessor && (
                  <button
                    onClick={() => navigate('/fruticultura/professor/equipamentos')}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#27633b] py-3 px-4 text-xs font-bold text-white shadow-lg shadow-[#27633b]/20 hover:bg-[#1a4428] transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>Ver materiais disponíveis</span>
                    <ExternalLink className="h-3.5 w-3.5 ml-1" />
                  </button>
                )}
              </div>
            ) : (
              <>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Cultura Plantada
                  </span>
                  <p className="mt-0.5 text-sm font-bold text-slate-800 flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: CORES_FRUTEIRAS[selectedQuadra.tipoFruteira].copa }}
                    />
                    {selectedQuadra.culturas.join(', ')}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-emerald-50/50 p-2.5 border border-emerald-100">
                  <div className="text-center">
                    <span className="text-[10px] text-slate-500 font-medium">Plantas</span>
                    <p className="font-bold text-slate-800">{totalPlantas(selectedQuadra)}</p>
                  </div>
                  <div className="text-center border-x border-emerald-100">
                    <span className="text-[10px] text-slate-500 font-medium">Fileiras</span>
                    <p className="font-bold text-emerald-700">{selectedQuadra.linhas}</p>
                  </div>
                  <div className="text-center">
                    <span className="text-[10px] text-slate-500 font-medium">Por fileira</span>
                    <p className="font-bold text-slate-800">{selectedQuadra.colunas}</p>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100 text-[11px] flex items-center justify-between">
                  <span className="font-semibold text-slate-500">Espaçamento da grade:</span>
                  <span className="font-mono font-bold text-slate-700">
                    {selectedQuadra.passoX} × {selectedQuadra.passoY} px
                  </span>
                </div>

                {selectedQuadra.podeEditar && isProfessor && (
                  <div className="pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/fruticultura/professor/areas/${encodeURIComponent(selectedQuadra.id)}`)
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#27633b] py-3 px-4 text-xs font-bold text-white shadow-lg shadow-[#27633b]/20 hover:bg-[#1a4428] transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                    >
                      <span>Ver mais</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {isAluno && selectedQuadra.designadaAoAluno && (
                  <div className="pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/fruticultura/aluno/areas/${encodeURIComponent(selectedQuadra.id)}`)
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#27633b] py-3 px-4 text-xs font-bold text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] transition cursor-pointer"
                    >
                      <span>Ver mais</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      )}

      {/* 6. MENU LATERAL */}
      <PomarMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        quadras={quadras}
        onFocusQuadra={(id) => mapRef.current?.focusQuadra(id)}
      />
    </div>
  );
};
