import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Menu,
  Wrench,
  Package,
  Apple,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  AlertCircle,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../../../../components/Button';
import { BackButton } from '../../../../components/BackButton';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { PomarMenu } from '../../components/PomarMenu';
import {
  fruticulturaService,
  equipamentoApiToMaterialCompat,
} from '../../../../services/fruticulturaService';
import { MaterialEquipamentoCompat } from '../../../../types/fruticultura';
import { ApiError } from '../../../../services/apiClient';

export type MaterialEquipamento = MaterialEquipamentoCompat;

interface EquipamentosErrorState {
  status?: number;
  message: string;
}

const CATEGORIAS = ['todas', 'Ferramenta', 'Colheita', 'Irrigação', 'Insumo', 'EPI'] as const;

export const SalaEquipamentosPage: React.FC = () => {
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [materiais, setMateriais] = useState<MaterialEquipamento[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<EquipamentosErrorState | null>(null);
  const [busca, setBusca] = useState('');
  const [categoriaAtiva, setCategoriaAtiva] = useState<string>('todas');

  const carregarEquipamentos = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const resposta = await fruticulturaService.listarEquipamentos();
      if (reqId !== requestIdRef.current) return;

      setMateriais(resposta.map(equipamentoApiToMaterialCompat));
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setMateriais([]);
      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          status: 403,
          message:
            err.message ||
            'Você não possui permissão para visualizar a Sala de Equipamentos.',
        });
      } else {
        setErrorState({
          status: err instanceof ApiError ? err.status : undefined,
          message:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os materiais da Sala de Equipamentos.',
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void carregarEquipamentos();
    return () => {
      requestIdRef.current++;
    };
  }, [carregarEquipamentos]);

  const filtrados = materiais.filter((m) => {
    const termo = busca.toLowerCase();
    const matchBusca =
      m.nome.toLowerCase().includes(termo) ||
      m.localizacao.toLowerCase().includes(termo);
    const matchCategoria = categoriaAtiva === 'todas' || m.categoria === categoriaAtiva;
    return matchBusca && matchCategoria;
  });

  const totalItensDisponiveis = materiais.reduce((acc, m) => acc + m.quantidadeDisponivel, 0);
  const itensManutencao = materiais.filter((m) => m.estado === 'Necessita Manutenção').length;

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 pb-16 font-sans">
      {/* Top Header & Navigation (mesmo padrão visual de Minhas Turmas) */}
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

          <BackButton to="/fruticultura/professor/pomar" />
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
              Equipamentos &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        <section>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#1a4428]">
            <Wrench className="h-3.5 w-3.5" />
            <span>Pomar Experimental</span>
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Sala de Equipamentos &amp; Insumos
          </h1>
        </section>
        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <div>
              <p className="text-sm font-bold text-slate-800">Carregando inventário de equipamentos...</p>
              <p className="mt-1 text-xs text-slate-500">
                Consultando materiais e ferramentas cadastrados no servidor.
              </p>
            </div>
          </div>
        )}

        {!isLoading && errorState && (
          <div
            role="alert"
            className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm"
          >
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
                ? 'Acesso negado à Sala de Equipamentos'
                : 'Não foi possível carregar os equipamentos'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">{errorState.message}</p>
            <div className="mt-5 flex justify-center">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void carregarEquipamentos()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !errorState && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Total de Itens Cadastrados
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#27633b]">
                    <Package className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-black text-slate-900">{materiais.length}</p>
                <p className="text-xs text-slate-500 mt-0.5">tipos de materiais e ferramentas</p>
              </div>

              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Unidades Disponíveis
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-black text-blue-700">{totalItensDisponiveis}</p>
                <p className="text-xs text-slate-500 mt-0.5">prontos para atividades práticas</p>
              </div>

              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Manutenção / Revisão
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-black text-amber-700">{itensManutencao}</p>
                <p className="text-xs text-slate-500 mt-0.5">equipamento aguardando afiação/reparo</p>
              </div>

              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Responsável pelo Setor
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-sm font-bold text-slate-900 truncate">
                  {user?.nome || 'Docente de Fruticultura'}
                </p>
                <p className="text-xs text-emerald-800 font-semibold mt-0.5">UEP Fruticultura • IFPE</p>
              </div>
            </div>

            {materiais.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
                <Package className="h-10 w-10 text-[#27633b]/70" />
                <h2 className="mt-3 text-base font-bold text-slate-800">
                  Nenhum equipamento cadastrado na Sala de Equipamentos
                </h2>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  Os materiais e ferramentas da UEP Fruticultura aparecerão aqui assim que estiverem registrados no servidor.
                </p>
                <div className="mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void carregarEquipamentos()}
                    leftIcon={<RefreshCw className="h-4 w-4" />}
                  >
                    Atualizar lista
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {/* Filter and Search Bar */}
                <div className="rounded-2xl border border-emerald-900/10 bg-white p-4 shadow-sm space-y-3">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="relative flex-1">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={busca}
                        onChange={(e) => setBusca(e.target.value)}
                        placeholder="Buscar material por nome, ferramenta ou localização..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-[#27633b] focus:outline-none focus:ring-1 focus:ring-[#27633b] transition"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                      <Filter className="h-4 w-4 text-slate-400 shrink-0 ml-1 mr-1" />
                      {CATEGORIAS.map((cat) => (
                        <button
                          key={cat}
                          onClick={() => setCategoriaAtiva(cat)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                            categoriaAtiva === cat
                              ? 'bg-[#27633b] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {cat === 'todas' ? 'Todas as Categorias' : cat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Inventory List / Table */}
                <div className="overflow-hidden rounded-2xl border border-emerald-900/10 bg-white shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3.5">Material / Ferramenta</th>
                          <th className="px-5 py-3.5">Categoria</th>
                          <th className="px-5 py-3.5 text-center">Disponível / Total</th>
                          <th className="px-5 py-3.5">Estado</th>
                          <th className="px-5 py-3.5">Localização no Depósito</th>
                          <th className="px-5 py-3.5 text-right">Última Revisão</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filtrados.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-slate-400">
                              Nenhum material encontrado com os filtros informados.
                            </td>
                          </tr>
                        ) : (
                          filtrados.map((m) => {
                            const percentual =
                              m.quantidadeTotal > 0
                                ? Math.round((m.quantidadeDisponivel / m.quantidadeTotal) * 100)
                                : 0;
                            const isCritico = percentual < 30;

                            return (
                              <tr key={m.id} className="hover:bg-slate-50/70 transition">
                                <td className="px-5 py-4">
                                  <div className="flex items-center gap-3">
                                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 shrink-0">
                                      <Wrench className="h-4 w-4 text-[#27633b]" />
                                    </div>
                                    <div>
                                      <p className="font-bold text-slate-900 text-sm leading-tight">{m.nome}</p>
                                      <p className="text-[11px] text-slate-400 mt-0.5">Código: {m.id}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-5 py-4">
                                  <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                                    {m.categoria}
                                  </span>
                                </td>
                                <td className="px-5 py-4 text-center">
                                  <div className="inline-flex flex-col items-center">
                                    <span
                                      className={`font-mono text-sm font-extrabold ${
                                        isCritico ? 'text-amber-600' : 'text-slate-800'
                                      }`}
                                    >
                                      {m.quantidadeDisponivel}{' '}
                                      <span className="text-slate-400 font-normal">/ {m.quantidadeTotal}</span>
                                    </span>
                                    <span className="text-[10px] text-slate-400">{m.unidade}</span>
                                  </div>
                                </td>
                                <td className="px-5 py-4">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                      m.estado === 'Excelente'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : m.estado === 'Bom'
                                        ? 'bg-blue-50 text-blue-700'
                                        : 'bg-amber-50 text-amber-700'
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        m.estado === 'Excelente'
                                          ? 'bg-emerald-500'
                                          : m.estado === 'Bom'
                                          ? 'bg-blue-500'
                                          : 'bg-amber-500'
                                      }`}
                                    />
                                    {m.estado}
                                  </span>
                                </td>
                                <td className="px-5 py-4 font-medium text-slate-600">{m.localizacao}</td>
                                <td className="px-5 py-4 text-right text-slate-500 font-mono text-[11px]">
                                  {m.ultimaManutencao || '—'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </main>

      <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
