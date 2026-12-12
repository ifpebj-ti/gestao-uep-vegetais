import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Apple,
  ArrowRight,
  Layers,
  Menu,
  RefreshCw,
  Search,
  ShieldAlert,
  Sprout,
  TreeDeciduous,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { QuadraPomarApi } from '../../../../types/fruticultura';

interface AreasErrorState {
  status?: number;
  message: string;
}

export const AlunoAreasFruticulturaPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const isAlunoFruticultura =
    user?.role === 'ALUNO' && user?.uep === 'fruticultura';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [areas, setAreas] = useState<QuadraPomarApi[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<AreasErrorState | null>(null);
  const [busca, setBusca] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState<string>('todas');

  const carregarAreas = useCallback(async () => {
    if (!isAlunoFruticultura) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const resposta = await fruticulturaService.listarQuadras();
      if (reqId !== requestIdRef.current) return;

      const produtivas = resposta.filter(
        (q) => q.tipo !== 'equipamento' && q.responsaveis.length > 0
      );
      setAreas(produtivas);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setAreas([]);
      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          status: 403,
          message:
            err.message ||
            'Você ainda não possui vínculo ativo com uma turma ou quadra da UEP Fruticultura.',
        });
      } else {
        setErrorState({
          status: err instanceof ApiError ? err.status : undefined,
          message:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar suas áreas produtivas.',
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [isAlunoFruticultura]);

  useEffect(() => {
    void carregarAreas();
    return () => {
      requestIdRef.current++;
    };
  }, [carregarAreas]);

  const tiposDisponiveis = useMemo(() => {
    const set = new Set<string>();
    areas.forEach((a) => set.add(a.tipoFruteira));
    return ['todas', ...Array.from(set)];
  }, [areas]);

  const areasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return areas.filter((a) => {
      const matchTipo = tipoFiltro === 'todas' || a.tipoFruteira === tipoFiltro;
      if (!matchTipo) return false;
      if (!termo) return true;
      return (
        a.nome.toLowerCase().includes(termo) ||
        a.codigo.toLowerCase().includes(termo) ||
        a.culturas.some((c) => c.toLowerCase().includes(termo))
      );
    });
  }, [areas, busca, tipoFiltro]);

  if (!isAlunoFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 pb-16 font-sans">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 pt-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu de navegação do sistema"
            className="group flex h-11 items-center gap-2 rounded-2xl bg-[#27633b] px-4 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition cursor-pointer"
            title="Menu do Sistema Terrarium"
          >
            <Menu className="h-4 w-4 transition group-hover:rotate-6" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>

          <BackButton to="/fruticultura/aluno/pomar" />
        </div>

        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-900/10 bg-white/90 px-4 py-2 shadow-sm backdrop-blur-md">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-[#27633b] to-[#4ade80] text-white shadow-sm">
            <Apple className="h-4 w-4" />
          </div>
          <div className="text-right">
            <span className="block text-sm font-bold text-[#27633b] leading-tight">
              {APP_CONFIG.name}
            </span>
            <p className="text-[10px] font-semibold text-emerald-900/70 tracking-wide uppercase">
              Minhas Áreas &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        <section className="rounded-3xl border border-emerald-900/10 bg-gradient-to-br from-white via-emerald-50/30 to-emerald-100/30 p-6 sm:p-8 shadow-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#1a4428]">
            <TreeDeciduous className="h-3.5 w-3.5" />
            <span>Pomar Experimental</span>
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Minhas Áreas Produtivas
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
            Consulte as quadras de frutíferas vinculadas à sua conta, acompanhe as plantas
            registradas e registre manejos de campo.
          </p>
        </section>

        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="text-sm font-bold text-slate-800">
              Carregando suas áreas produtivas...
            </p>
          </div>
        )}

        {!isLoading && errorState && (
          <div
            role="alert"
            className="mx-auto max-w-lg rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm"
          >
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                errorState.status === 403 ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600'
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
                ? 'Sem vínculo ativo no Pomar'
                : 'Não foi possível carregar suas áreas'}
            </h2>
            <p className="mt-2 text-xs text-slate-600">{errorState.message}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate('/fruticultura/aluno/turmas')}
              >
                Ir para Minhas Turmas
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void carregarAreas()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !errorState && (
          <>
            {areas.length > 0 && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar área, código ou cultura (ex: Goiaba, Manga)..."
                    aria-label="Buscar área produtiva"
                    className="w-full rounded-2xl border border-emerald-900/10 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-800 shadow-xs focus:border-[#27633b] focus:outline-hidden"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {tiposDisponiveis.map((tipo) => (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => setTipoFiltro(tipo)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize transition cursor-pointer ${
                        tipoFiltro === tipo
                          ? 'bg-[#27633b] text-white shadow-xs'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      {tipo === 'todas' ? 'Todas' : tipo}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {areasFiltradas.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-emerald-900/20 bg-white p-12 text-center shadow-xs">
                <TreeDeciduous className="mx-auto h-12 w-12 text-slate-300" />
                <h2 className="mt-3 text-base font-bold text-slate-700">
                  {areas.length === 0
                    ? 'Nenhuma área produtiva vinculada à sua conta'
                    : 'Nenhuma área encontrada para o filtro selecionado'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {areas.length === 0
                    ? 'Solicite ao docente responsável a vinculação a uma quadra do Pomar.'
                    : 'Ajuste os termos de busca ou selecione outro tipo de fruteira.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {areasFiltradas.map((area) => {
                  const totalPosicoes = area.colunas * area.linhas;
                  const plantasAtivas = area.plantas.filter((p) => p.estado === 'ativa').length;
                  return (
                    <div
                      key={area.id}
                      className="flex flex-col justify-between rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm hover:shadow-md transition"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#27633b]">
                            {area.codigo}
                          </span>
                          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                            {area.tipoFruteira}
                          </span>
                        </div>

                        <h2 className="mt-3 text-lg font-extrabold text-slate-900">{area.nome}</h2>
                        <p className="mt-1 text-xs text-slate-600">
                          Culturas:{' '}
                          <strong className="text-slate-800">
                            {area.culturas.length > 0 ? area.culturas.join(', ') : 'Não informada'}
                          </strong>
                        </p>

                        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-xs">
                          <div className="flex items-center gap-1.5 text-slate-600">
                            <Layers className="h-3.5 w-3.5 text-[#27633b]" />
                            <span>
                              {area.colunas}x{area.linhas} ({totalPosicoes} pos.)
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-600">
                            <Sprout className="h-3.5 w-3.5 text-[#27633b]" />
                            <span>{plantasAtivas} ativas</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 pt-3 border-t border-slate-100">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={() => navigate(`/fruticultura/aluno/areas/${area.id}`)}
                          rightIcon={<ArrowRight className="h-4 w-4" />}
                        >
                          Acompanhar Área
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
