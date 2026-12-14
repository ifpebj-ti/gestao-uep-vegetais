import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  GraduationCap,
  Sprout,
  Calendar,
  Clock,
  ArrowRight,
  ListTodo,
  UserCheck,
  AlertCircle,
  RefreshCw,
  Layers,
  Compass,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { TerrariumMap, TerrariumMapRef } from '../../components/TerrariumMap';
import { TerrariumMenu } from '../../components/TerrariumMenu';
import { EntrarTurmaModal } from '../../components/EntrarTurmaModal';
import { Button } from '../../../../components/Button';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { CanteiroData } from '../../data/horticulturaData';
import {
  canteiroLayoutService,
  DimensoesTerreno,
  isTipoInfraestrutura,
} from '../../../../services/canteiroLayoutService';
import { Turma, turmaService, TarefaAluno } from '../../../../services/turmaService';

export const AlunoMapaPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshSession } = useAuth();

  const mapRef = useRef<TerrariumMapRef>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [modalEntrarTurmaAberto, setModalEntrarTurmaAberto] = useState(false);
  const [activePreset, setActivePreset] = useState<'isometric' | 'topdown' | 'ground'>('isometric');
  const [modoVisualizacao, setModoVisualizacao] = useState<'meus_canteiros' | 'mapa_geral'>(() =>
    new URLSearchParams(location.search).get('view') === 'canteiros' ? 'meus_canteiros' : 'mapa_geral'
  );

  const handleCameraPreset = (preset: 'isometric' | 'topdown' | 'ground' | 'reset') => {
    if (preset !== 'reset') setActivePreset(preset);
    mapRef.current?.setCameraPreset(preset);
  };

  const presetClass = (preset: string) =>
    `flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
      activePreset === preset ? 'bg-[#27633b] text-white shadow-sm' : 'text-slate-700 hover:bg-emerald-50'
    }`;

  const alunoNome = user?.nome || 'Aluno';

  // Carrega ou busca a turma em que o aluno está vinculado
  const [turmaAtiva, setTurmaAtiva] = useState<Turma | null>(null);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [turmasConsultadasComSucesso, setTurmasConsultadasComSucesso] = useState(false);
  const [erroTurmas, setErroTurmas] = useState<string | null>(null);

  // Lista de tarefas do estudante (PostgreSQL via API)
  const [tarefas, setTarefas] = useState<TarefaAluno[]>([]);

  const [canteirosAtivos, setCanteirosAtivos] = useState<CanteiroData[]>([]);
  const [terreno, setTerreno] = useState<DimensoesTerreno | null>(null);
  const [erroCanteiros, setErroCanteiros] = useState<string | null>(null);

  const carregarDadosServidor = useCallback(async () => {
    setCarregandoDados(true);
    setErroTurmas(null);
    setErroCanteiros(null);
    try {
      const [turmas, lista, dimensoes, tarefasApi] = await Promise.all([
        turmaService.listarTurmas(),
        canteiroLayoutService.listarCanteiros(),
        canteiroLayoutService.obterDimensoesTerreno(),
        turmaService.listarTarefas().catch(() => [] as TarefaAluno[]),
      ]);
      setTurmaAtiva(turmas[0] ?? null);
      setTurmasConsultadasComSucesso(true);
      setCanteirosAtivos(lista);
      setTerreno(dimensoes);
      setTarefas(tarefasApi);
    } catch (err: unknown) {
      setErroTurmas(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os canteiros ativos do servidor.',
      );
    } finally {
      setCarregandoDados(false);
    }
  }, []);

  useEffect(() => {
    void carregarDadosServidor();
  }, [carregarDadosServidor]);

  // Canteiros ativos sob responsabilidade do aluno (fonte oficial: PostgreSQL via API)
  const meusCanteiros = useMemo(() => {
    const cultivoAtivos = canteirosAtivos.filter((c) => !isTipoInfraestrutura(c.tipo));
    const vinculadosApi = cultivoAtivos.filter(
      (c) => Array.isArray(c.responsaveis) && c.responsaveis.length > 0,
    );
    // A API já retorna somente os canteiros autorizados e seus responsáveis.
    // Não há fallback para IDs armazenados no navegador ou em contratos antigos.
    return vinculadosApi;
  }, [canteirosAtivos]);

  const tarefasPendentes = useMemo(
    () => tarefas.filter((t) => !t.concluida),
    [tarefas]
  );

  const tarefasConcluidas = useMemo(
    () => tarefas.filter((t) => t.concluida),
    [tarefas]
  );

  const handleTurmaVinculadaComSucesso = async (turma: Turma) => {
    setTurmaAtiva(turma);
    setErroTurmas(null);
    setTurmasConsultadasComSucesso(true);
    setModalEntrarTurmaAberto(false);
    const atualizada = await refreshSession?.();
    if (atualizada?.uep === 'fruticultura') {
      navigate('/fruticultura/aluno/pomar', { replace: true });
      return;
    }
    await carregarDadosServidor();
  };

  const erroServidorGeral = erroTurmas || erroCanteiros;

  const handleAlternarTarefa = async (tarefaId: string, statusAtual: boolean) => {
    try {
      const atualizada = await turmaService.alternarStatusTarefa(tarefaId, !statusAtual);
      setTarefas((prev) => prev.map((t) => (t.id === tarefaId ? atualizada : t)));
    } catch {
      // Mantém estado atual caso a API rejeite a alteração
    }
  };

  return (
    <div className="flex h-screen flex-col bg-[#f4f1e7] text-slate-800 overflow-hidden font-sans">
      {/* Modal de Primeiro Acesso: Digite o Código da Turma */}
      <EntrarTurmaModal
        isOpen={
          modalEntrarTurmaAberto ||
          (!carregandoDados && turmasConsultadasComSucesso && !erroTurmas && !turmaAtiva)
        }
        onSuccess={handleTurmaVinculadaComSucesso}
        onClose={turmaAtiva ? () => setModalEntrarTurmaAberto(false) : undefined}
      />

      {/* Cabeçalho flutuante no padrão Fruticultura (Menu + Marca) */}
      <header
        className={
          modoVisualizacao === 'mapa_geral'
            ? 'pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between p-4 sm:p-6'
            : 'mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:px-8 z-20'
        }
      >
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu de navegação do sistema"
            className="group flex h-12 items-center gap-2.5 rounded-2xl bg-[#27633b] px-4 text-white shadow-xl shadow-[#27633b]/25 transition-all duration-200 hover:bg-[#1a4428] hover:scale-105 active:scale-95 cursor-pointer"
            title="Menu do Sistema Terrarium"
          >
            <Menu className="h-5 w-5 transition group-hover:rotate-6" />
            <span className="hidden text-xs font-bold tracking-wider uppercase sm:inline">Menu</span>
          </button>
        </div>

        {/* Marca Terrarium */}
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-emerald-900/10 bg-white/90 px-4 py-2 shadow-xl backdrop-blur-md">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-[#27633b] to-[#4ade80] text-white shadow-sm">
            <Sprout className="h-4 w-4" />
          </div>
          <div className="text-right">
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-sm font-bold text-[#27633b] font-brand leading-tight">
                {APP_CONFIG.name}
              </span>
              <span className="rounded-full bg-[#27633b]/10 px-2 py-0.5 text-[10px] font-bold text-[#27633b]">
                Área do Aluno
              </span>
            </div>
            <p className="text-[10px] font-semibold text-emerald-900/70 tracking-wide uppercase">
              UEP Olericultura &bull; IFPE
            </p>
          </div>
        </div>
      </header>

      {/* Corpo da Página do Aluno */}
      {modoVisualizacao === 'mapa_geral' ? (
        /* Modo Consulta Geral: Mapa Interativo 3D (somente leitura, dados da API) */
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-4 sm:top-6 z-20 flex justify-center px-4">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-emerald-900/10 bg-white/90 p-1.5 shadow-xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => handleCameraPreset('topdown')}
                className={presetClass('topdown')}
                title="Visualização 2D em Planta Baixa"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Planta Baixa (2D)</span>
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('isometric')}
                className={presetClass('isometric')}
                title="Visualização Isométrica Tridimensional"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>3D Isométrica</span>
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('ground')}
                className={presetClass('ground')}
                title="Visão no Nível do Solo"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Nível do Solo</span>
              </button>
              <div className="h-4 w-px bg-slate-200" />
              <button
                type="button"
                onClick={() => handleCameraPreset('reset')}
                className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                title="Resetar Câmera"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Resetar</span>
              </button>
            </div>
          </div>

          {erroServidorGeral && (
            <div
              role="alert"
              className="absolute top-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-2xl border border-red-200 bg-white/95 px-4 py-2.5 text-xs font-semibold text-red-900 shadow-lg"
            >
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
              <span>{erroServidorGeral}</span>
              <button
                type="button"
                onClick={() => void carregarDadosServidor()}
                className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Recarregar</span>
              </button>
            </div>
          )}
          <TerrariumMap
            ref={mapRef}
            selectedCanteiroId={null}
            canteiros={canteirosAtivos}
            terreno={terreno}
            onSelectCanteiro={(canteiro: CanteiroData | null) => {
              if (canteiro && !isTipoInfraestrutura(canteiro.tipo)) {
                navigate(`/olericultura/aluno/canteiro/${canteiro.id}`);
              }
            }}
          />
        </div>
      ) : (
        /* Modo Painel de Acompanhamento do Aluno */
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            {/* Boas-vindas ao Aluno */}
            <div className="rounded-3xl border border-stone-200/80 bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#27633b]">
                    Painel do Estudante
                  </span>
                  <h1 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                    Olá, {alunoNome.split(' ')[0]}!
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    Aqui você gerencia seus canteiros sob orientação do{' '}
                    <strong>{turmaAtiva?.professorNome || 'Professor'}</strong> e lança suas tarefas diárias de campo.
                  </p>
                  {turmaAtiva && (
                    <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-1 text-xs text-emerald-900">
                      <GraduationCap className="h-3.5 w-3.5 text-emerald-700" />
                      <span>
                        Turma: <strong>{turmaAtiva.codigo}</strong> ({turmaAtiva.nome})
                      </span>
                      <button
                        type="button"
                        onClick={() => setModalEntrarTurmaAberto(true)}
                        className="ml-1 text-[11px] font-bold text-emerald-700 underline hover:text-emerald-950 cursor-pointer"
                      >
                        Trocar
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-2xl bg-stone-50 border border-stone-200/80 p-3 text-center min-w-[100px]">
                    <span className="block text-[11px] font-bold uppercase text-slate-400">
                      Canteiros
                    </span>
                    <span className="text-xl font-extrabold text-slate-800">
                      {meusCanteiros.length}
                    </span>
                  </div>

                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200/80 p-3 text-center min-w-[100px]">
                    <span className="block text-[11px] font-bold uppercase text-emerald-700">
                      Tarefas Pendentes
                    </span>
                    <span className="text-xl font-extrabold text-emerald-800">
                      {tarefasPendentes.length}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Grid Principal: Seus Canteiros (Esquerda) e Lista de Tarefas (Direita) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Seção 1: Meus Canteiros Designados (2 Colunas) */}
              <div className="lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sprout className="h-5 w-5 text-[#27633b]" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Meus Canteiros Designados
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500">
                    Clique no canteiro para abrir a ficha simplificada e tarefas
                  </span>
                </div>

                 {carregandoDados ? (
                  <div role="status" className="rounded-3xl border border-stone-200 bg-white p-10 text-center text-xs font-semibold text-slate-500">
                    Carregando canteiros ativos da UEP...
                  </div>
                ) : erroServidorGeral ? (
                  <div role="alert" className="rounded-3xl border border-red-200 bg-white p-8 text-center space-y-3">
                    <AlertCircle className="mx-auto h-7 w-7 text-red-500" />
                    <p className="text-xs font-bold text-red-900">{erroServidorGeral}</p>
                    <Button type="button" variant="secondary" size="sm" onClick={() => void carregarDadosServidor()}>
                      Tentar novamente
                    </Button>
                  </div>
                ) : meusCanteiros.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
                    <Sprout className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-3 text-sm font-bold text-slate-700">
                      Nenhum canteiro vinculado no momento
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Peça ao seu professor para vincular sua turma aos canteiros da horta.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {meusCanteiros.map((canteiro) => {
                      const tarefasDoCanteiro = tarefas.filter(
                        (t) => t.canteiroId === canteiro.id && !t.concluida
                      );

                      return (
                        <div
                          key={canteiro.id}
                          onClick={() =>
                            navigate(`/olericultura/aluno/canteiro/${canteiro.id}`)
                          }
                          className="group relative flex flex-col justify-between rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-1 hover:shadow-md cursor-pointer"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="rounded-xl bg-[#27633b]/10 px-2.5 py-1 text-xs font-extrabold text-[#27633b]">
                                {canteiro.codigo}
                              </span>
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                                style={{
                                  backgroundColor: `${canteiro.statusColor}18`,
                                  color: canteiro.statusColor,
                                }}
                              >
                                {canteiro.statusLabel}
                              </span>
                            </div>

                            <h3 className="mt-3 text-lg font-bold text-slate-900 group-hover:text-[#27633b] transition">
                              {canteiro.cultura}
                            </h3>
                            {canteiro.variedade && (
                              <p className="text-xs text-slate-500">
                                Cultivar: {canteiro.variedade}
                              </p>
                            )}

                            <div className="mt-4 flex items-center gap-4 text-xs text-slate-500 border-t border-slate-100 pt-3">
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                <span>{canteiro.diasPlantio} dias</span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                            <span className="text-[11px] font-semibold text-slate-500">
                              {tarefasDoCanteiro.length === 0
                                ? 'Nenhuma pendência'
                                : `${tarefasDoCanteiro.length} tarefa(s) pendente(s)`}
                            </span>
                            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-slate-600 group-hover:bg-[#27633b] group-hover:text-white transition">
                              <ArrowRight className="h-3.5 w-3.5" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Seção 2: Minhas Tarefas de Campo & Visto do Professor (1 Coluna) */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ListTodo className="h-5 w-5 text-[#27633b]" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Minhas Atividades
                    </h2>
                  </div>
                  <span className="text-xs font-bold text-emerald-700">
                    {tarefasConcluidas.length}/{tarefas.length} Concluídas
                  </span>
                </div>

                <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-sm space-y-3">
                  {tarefas.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      Você ainda não cadastrou tarefas. Abra um canteiro para planejar suas atividades práticas!
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {tarefas.map((t) => (
                        <div
                          key={t.id}
                          className={`flex items-start gap-3 rounded-2xl border p-3.5 transition ${
                            t.concluida
                              ? 'border-emerald-200/60 bg-emerald-50/40 text-slate-500'
                              : 'border-stone-200/80 bg-stone-50/60 text-slate-800'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={t.concluida}
                            onChange={() => handleAlternarTarefa(t.id, t.concluida)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 accent-[#27633b]"
                          />

                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-xs font-bold ${
                                t.concluida ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {t.titulo}
                            </p>
                            {t.descricao && (
                              <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                                {t.descricao}
                              </p>
                            )}

                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                              <span className="rounded-md bg-stone-200/70 px-1.5 py-0.5 font-bold uppercase text-slate-700">
                                {t.canteiroId.toUpperCase()}
                              </span>

                              {t.vistoProfessor ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800">
                                  <UserCheck className="h-3 w-3" />
                                  <span>Visto Docente</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Clock className="h-3 w-3" />
                                  <span>Aguardando Visto</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      <TerrariumMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        alunoViewMode={modoVisualizacao}
        onSelectAlunoViewMode={setModoVisualizacao}
      />
    </div>
  );
};

