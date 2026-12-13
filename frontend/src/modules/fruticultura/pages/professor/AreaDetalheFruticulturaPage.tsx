import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  Apple,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  Menu,
  Plus,
  RefreshCw,
  ShieldAlert,
  TreeDeciduous,
  UserCheck,
  Users,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import { AlunoResumo, canteiroService } from '../../../../services/canteiroService';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { TurmaApi, turmaService } from '../../../../services/turmaService';
import {
  ManejoPomarApi,
  QuadraPomarApi,
  SituacaoManejoPomar,
  TipoManejoPomar,
} from '../../../../types/fruticultura';

interface AreaErrorState {
  status?: number;
  message: string;
}

const TIPO_MANEJO_LABEL: Record<TipoManejoPomar, string> = {
  poda: 'Poda',
  irrigacao: 'Irrigação',
  adubacao: 'Adubação',
  colheita: 'Colheita',
  controle_pragas: 'Controle de Pragas',
  outro: 'Outro',
};

const SITUACAO_MANEJO_LABEL: Record<SituacaoManejoPomar, string> = {
  planejado: 'Planejado',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

export const AreaDetalheFruticulturaPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const isProfessorFruticultura =
    user?.role === 'PROFESSOR' && user?.uep === 'fruticultura';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'geral' | 'manejos' | 'historico'>('geral');
  const [area, setArea] = useState<QuadraPomarApi | null>(null);
  const [manejos, setManejos] = useState<ManejoPomarApi[]>([]);
  const [alunos, setAlunos] = useState<AlunoResumo[]>([]);
  const [turmas, setTurmas] = useState<TurmaApi[]>([]);
  const [idsResponsaveis, setIdsResponsaveis] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<AreaErrorState | null>(null);

  const [salvandoEquipe, setSalvandoEquipe] = useState(false);
  const [msgEquipe, setMsgEquipe] = useState<string | null>(null);
  const [erroAuxiliar, setErroAuxiliar] = useState<string | null>(null);

  const [tipoManejo, setTipoManejo] = useState<TipoManejoPomar>('poda');
  const [situacaoManejo, setSituacaoManejo] = useState<SituacaoManejoPomar>('concluido');
  const [descricaoManejo, setDescricaoManejo] = useState('');
  const [salvandoManejo, setSalvandoManejo] = useState(false);
  const [erroManejo, setErroManejo] = useState<string | null>(null);

  const carregarDados = useCallback(async () => {
    if (!isProfessorFruticultura || !id) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);
    setErroAuxiliar(null);

    try {
      const [quadraRes, manejosRes, alunosRes, turmasRes] = await Promise.all([
        fruticulturaService.buscarQuadra(id),
        fruticulturaService.listarManejos(id),
        canteiroService.getAlunos().then(
          (data) => ({ ok: true as const, data }),
          () => ({ ok: false as const, data: [] as AlunoResumo[] })
        ),
        turmaService.listarTurmasApi().then(
          (data) => ({ ok: true as const, data }),
          () => ({ ok: false as const, data: [] as TurmaApi[] })
        ),
      ]);
      if (reqId !== requestIdRef.current) return;

      setArea(quadraRes);
      setIdsResponsaveis(quadraRes.responsaveis.map((r) => r.id));
      setManejos(manejosRes);
      setAlunos(alunosRes.data);
      setTurmas(turmasRes.data.filter((t) => t.uep === 'fruticultura'));

      if (!alunosRes.ok || !turmasRes.ok) {
        const falhas = [
          !alunosRes.ok ? 'lista de discentes' : null,
          !turmasRes.ok ? 'turmas vinculadas' : null,
        ]
          .filter(Boolean)
          .join(' e ');
        setErroAuxiliar(
          `Não foi possível carregar ${falhas} do servidor. Tente atualizar a página.`
        );
      }
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setArea(null);
      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          status: 403,
          message: err.message || 'Você não possui permissão para acessar esta área.',
        });
      } else {
        setErrorState({
          status: err instanceof ApiError ? err.status : undefined,
          message:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os detalhes da área.',
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [id, isProfessorFruticultura]);

  useEffect(() => {
    void carregarDados();
    return () => {
      requestIdRef.current++;
    };
  }, [carregarDados]);

  if (!isProfessorFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  const handleToggleAluno = (alunoId: string) => {
    setIdsResponsaveis((prev) =>
      prev.includes(alunoId) ? prev.filter((item) => item !== alunoId) : [...prev, alunoId]
    );
  };

  const handleSalvarResponsaveis = async () => {
    if (!area) return;
    setSalvandoEquipe(true);
    setMsgEquipe(null);
    try {
      const atualizados = await fruticulturaService.substituirResponsaveis(area.id, {
        alunoIds: idsResponsaveis,
      });
      setArea((prev) => (prev ? { ...prev, responsaveis: atualizados } : prev));
      setMsgEquipe('Alunos responsáveis atualizados com sucesso.');
    } catch (err: unknown) {
      setMsgEquipe(
        err instanceof Error ? err.message : 'Erro ao atualizar alunos responsáveis.'
      );
    } finally {
      setSalvandoEquipe(false);
    }
  };

  const handleCriarManejo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!area) return;
    setErroManejo(null);

    const descricao = descricaoManejo.trim();
    if (!descricao) {
      setErroManejo('Descreva a atividade realizada ou planejada.');
      return;
    }

    setSalvandoManejo(true);
    try {
      const criado = await fruticulturaService.criarManejo(area.id, {
        tipo: tipoManejo,
        situacao: situacaoManejo,
        descricao,
        realizadoEm: new Date().toISOString(),
      });
      setManejos((prev) => [criado, ...prev]);
      setDescricaoManejo('');
    } catch (err: unknown) {
      setErroManejo(
        err instanceof Error ? err.message : 'Não foi possível registrar o manejo.'
      );
    } finally {
      setSalvandoManejo(false);
    }
  };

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

          <BackButton to="/fruticultura/professor/areas" />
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
              Detalhes da Área &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="text-sm font-bold text-slate-800">Carregando dados da área...</p>
          </div>
        )}

        {!isLoading && errorState && (
          <div
            role="alert"
            className="mx-auto max-w-lg rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              {errorState.status === 403 ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <AlertCircle className="h-6 w-6" />
              )}
            </div>
            <h1 className="mt-4 text-base font-bold text-slate-900">
              {errorState.status === 403 ? 'Acesso negado' : 'Erro ao carregar área'}
            </h1>
            <p className="mt-2 text-xs text-slate-600">{errorState.message}</p>
            <div className="mt-5 flex justify-center">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void carregarDados()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !errorState && area && (
          <>
            {erroAuxiliar && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>{erroAuxiliar}</span>
              </div>
            )}
            {/* Cabeçalho da Área */}
            <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-[#1a4428]">
                      {area.codigo}
                    </span>
                    <span className="rounded-full bg-stone-100 px-3 py-0.5 text-xs font-bold uppercase text-slate-600">
                      {area.tipoFruteira}
                    </span>
                  </div>
                  <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
                    {area.nome}
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    Culturas: <strong>{area.culturas.join(', ') || 'Não informada'}</strong>{' '}
                    &bull; Grade: <strong>{area.colunas} x {area.linhas}</strong> ({area.colunas * area.linhas} posições)
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('geral')}
                    className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                      activeTab === 'geral'
                        ? 'bg-[#27633b] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <TreeDeciduous className="h-3.5 w-3.5" />
                    <span>Visão Geral &amp; Equipe</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('manejos')}
                    className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                      activeTab === 'manejos'
                        ? 'bg-[#27633b] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Atividades ({manejos.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('historico')}
                    className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                      activeTab === 'historico'
                        ? 'bg-[#27633b] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>Histórico</span>
                  </button>
                </div>
              </div>
            </section>

            {activeTab === 'geral' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Alunos Responsáveis */}
                <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm space-y-4">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-5 w-5 text-[#27633b]" />
                    <h2 className="text-base font-extrabold text-slate-900">
                      Alunos Responsáveis ({area.responsaveis.length})
                    </h2>
                  </div>

                  {area.responsaveis.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhum aluno vinculado a esta área no momento.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {area.responsaveis.map((resp) => (
                        <li
                          key={resp.id}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="font-bold text-slate-800">{resp.nome}</span>
                          <span className="text-slate-500">{resp.email}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {alunos.length > 0 && (
                    <div className="border-t border-slate-100 pt-4 space-y-3">
                      <p className="text-xs font-bold text-slate-700">
                        Selecionar discentes da UEP Fruticultura:
                      </p>
                      <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                        {alunos.map((aluno) => (
                          <label
                            key={aluno.id}
                            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={idsResponsaveis.includes(aluno.id)}
                              onChange={() => handleToggleAluno(aluno.id)}
                            />
                            <span className="font-semibold text-slate-800">{aluno.nome}</span>
                            <span className="text-slate-400">({aluno.email})</span>
                          </label>
                        ))}
                      </div>
                      {msgEquipe && (
                        <p className="text-xs font-semibold text-[#27633b]">{msgEquipe}</p>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={salvandoEquipe}
                        onClick={() => void handleSalvarResponsaveis()}
                      >
                        Salvar Responsáveis
                      </Button>
                    </div>
                  )}
                </section>

                {/* Turmas & Dados de Plantio */}
                <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm space-y-4">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-[#27633b]" />
                    <h2 className="text-base font-extrabold text-slate-900">
                      Turmas &amp; Plantio
                    </h2>
                  </div>

                  <div className="rounded-2xl bg-slate-50 p-4 text-xs space-y-1.5">
                    <p>
                      <strong>Plantas cadastradas:</strong> {area.plantas.length}
                    </p>
                    <p>
                      <strong>Turmas ativas do docente:</strong>{' '}
                      {turmas.length > 0
                        ? turmas.map((t) => `${t.nome} (${t.codigo})`).join(', ')
                        : 'Nenhuma turma cadastrada'}
                    </p>
                  </div>

                  <div
                    role="note"
                    className="flex items-start gap-2.5 rounded-2xl border border-emerald-900/10 bg-emerald-50/40 p-3.5 text-xs text-slate-600"
                  >
                    <Info className="h-4 w-4 shrink-0 text-[#27633b] mt-0.5" />
                    <span>
                      O vínculo direto entre uma quadra específica e uma turma ainda depende de
                      campo dedicado no contrato de quadras do backend.
                    </span>
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'manejos' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Plus className="h-4 w-4 text-[#27633b]" />
                    <span>Registrar Atividade / Manejo</span>
                  </h2>
                  <form onSubmit={(e) => void handleCriarManejo(e)} className="mt-4 space-y-3">
                    <div>
                      <label
                        htmlFor="area-manejo-tipo"
                        className="block text-xs font-bold text-slate-600"
                      >
                        Tipo
                      </label>
                      <select
                        id="area-manejo-tipo"
                        value={tipoManejo}
                        onChange={(e) => setTipoManejo(e.target.value as TipoManejoPomar)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                      >
                        {Object.entries(TIPO_MANEJO_LABEL).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="area-manejo-situacao"
                        className="block text-xs font-bold text-slate-600"
                      >
                        Situação
                      </label>
                      <select
                        id="area-manejo-situacao"
                        value={situacaoManejo}
                        onChange={(e) => setSituacaoManejo(e.target.value as SituacaoManejoPomar)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                      >
                        {Object.entries(SITUACAO_MANEJO_LABEL).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="area-manejo-desc"
                        className="block text-xs font-bold text-slate-600"
                      >
                        Descrição
                      </label>
                      <textarea
                        id="area-manejo-desc"
                        rows={3}
                        value={descricaoManejo}
                        onChange={(e) => setDescricaoManejo(e.target.value)}
                        placeholder="Ex: Poda de limpeza e aplicação de adubo foliar."
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                    </div>
                    {erroManejo && (
                      <p role="alert" className="text-xs font-semibold text-red-600">
                        {erroManejo}
                      </p>
                    )}
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      fullWidth
                      isLoading={salvandoManejo}
                    >
                      Salvar Registro
                    </Button>
                  </form>
                </section>

                <section className="lg:col-span-2 rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm space-y-3">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Registros e Atividades ({manejos.length})
                  </h2>
                  {manejos.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhum manejo registrado para esta área até o momento.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {manejos.map((m) => (
                        <li
                          key={m.id}
                          className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#27633b]">
                              {TIPO_MANEJO_LABEL[m.tipo]} &bull; {SITUACAO_MANEJO_LABEL[m.situacao]}
                            </span>
                            <span className="text-slate-400">
                              {new Date(m.realizadoEm).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <p className="text-slate-700">{m.descricao}</p>
                          <p className="text-[11px] text-slate-500">
                            Responsável: {m.responsavelNome}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'historico' && (
              <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm space-y-3">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#27633b]" />
                  <span>Histórico de Acompanhamento</span>
                </h2>
                {manejos.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Ainda não há eventos registrados no histórico desta área.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {manejos.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#27633b] mt-0.5" />
                        <div>
                          <p className="font-bold text-slate-800">
                            {TIPO_MANEJO_LABEL[m.tipo]} ({SITUACAO_MANEJO_LABEL[m.situacao]})
                          </p>
                          <p className="text-slate-600">{m.descricao}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {new Date(m.realizadoEm).toLocaleString('pt-BR')} &bull;{' '}
                            {m.responsavelNome}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </main>

      <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
