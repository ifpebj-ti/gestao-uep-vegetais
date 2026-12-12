import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  Apple,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Menu,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sprout,
  Trash2,
  TreeDeciduous,
  UserCheck,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import {
  ManejoPomarApi,
  PlantaPomarApi,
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

export const AlunoAreaDetalheFruticulturaPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const isAlunoFruticultura =
    user?.role === 'ALUNO' && user?.uep === 'fruticultura';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'geral' | 'manejos' | 'historico'>('geral');
  const [area, setArea] = useState<QuadraPomarApi | null>(null);
  const [plantas, setPlantas] = useState<PlantaPomarApi[]>([]);
  const [manejos, setManejos] = useState<ManejoPomarApi[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<AreaErrorState | null>(null);

  const [tipoManejo, setTipoManejo] = useState<TipoManejoPomar>('poda');
  const [situacaoManejo, setSituacaoManejo] = useState<SituacaoManejoPomar>('concluido');
  const [plantaSelecionadaId, setPlantaSelecionadaId] = useState('');
  const [descricaoManejo, setDescricaoManejo] = useState('');
  const [salvandoManejo, setSalvandoManejo] = useState(false);
  const [erroManejo, setErroManejo] = useState<string | null>(null);
  const [sucessoManejo, setSucessoManejo] = useState<string | null>(null);
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState<string | null>(null);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);

  const carregarDados = useCallback(async () => {
    if (!isAlunoFruticultura || !id) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const [quadraRes, plantasRes, manejosRes] = await Promise.all([
        fruticulturaService.buscarQuadra(id),
        fruticulturaService.listarPlantas(id),
        fruticulturaService.listarManejos(id),
      ]);
      if (reqId !== requestIdRef.current) return;

      setArea(quadraRes);
      setPlantas(plantasRes);
      setManejos(manejosRes);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setArea(null);
      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          status: 403,
          message:
            err.message || 'Você não possui permissão para acessar esta área produtiva.',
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
  }, [id, isAlunoFruticultura]);

  useEffect(() => {
    void carregarDados();
    return () => {
      requestIdRef.current++;
    };
  }, [carregarDados]);

  if (!isAlunoFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  const handleCriarManejo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!area) return;
    setErroManejo(null);
    setSucessoManejo(null);

    const descricao = descricaoManejo.trim();
    if (!descricao) {
      setErroManejo('Descreva a atividade realizada ou planejada.');
      return;
    }

    setSalvandoManejo(true);
    try {
      const criado = await fruticulturaService.criarManejo(area.id, {
        plantaId: plantaSelecionadaId || null,
        tipo: tipoManejo,
        situacao: situacaoManejo,
        descricao,
        realizadoEm: new Date().toISOString(),
      });
      setManejos((prev) => [criado, ...prev]);
      setDescricaoManejo('');
      setPlantaSelecionadaId('');
      setSucessoManejo('Manejo registrado com sucesso.');
    } catch (err: unknown) {
      setErroManejo(
        err instanceof Error ? err.message : 'Não foi possível registrar o manejo.'
      );
    } finally {
      setSalvandoManejo(false);
    }
  };

  const meuUsuarioId = area?.responsaveis[0]?.id ?? null;

  const handleExcluirManejo = async (manejoId: string) => {
    setErroManejo(null);
    setSucessoManejo(null);
    setExcluindoId(manejoId);
    try {
      await fruticulturaService.removerManejo(manejoId);
      setManejos((prev) => prev.filter((item) => item.id !== manejoId));
      setConfirmandoExclusaoId(null);
      setSucessoManejo('Manejo removido com sucesso.');
    } catch (err: unknown) {
      setErroManejo(
        err instanceof Error ? err.message : 'Não foi possível remover o manejo.'
      );
    } finally {
      setExcluindoId(null);
    }
  };

  const plantasAtivas = plantas.filter((p) => p.estado === 'ativa');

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

          <BackButton to="/fruticultura/aluno/areas" />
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
                    &bull; Grade: <strong>{area.colunas} x {area.linhas}</strong> (
                    {area.colunas * area.linhas} posições)
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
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
                    <span>Visão Geral &amp; Plantas</span>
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
                    <span>Registrar Manejos ({manejos.length})</span>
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
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                    <span className="text-xs font-bold uppercase text-slate-500">
                      Capacidade da Quadra
                    </span>
                    <p className="mt-2 text-2xl font-black text-slate-900">
                      {area.colunas * area.linhas} posições
                    </p>
                  </div>
                  <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                    <span className="text-xs font-bold uppercase text-slate-500">
                      Plantas Ativas Registradas
                    </span>
                    <p className="mt-2 text-2xl font-black text-[#27633b]">
                      {plantasAtivas.length}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                    <span className="text-xs font-bold uppercase text-slate-500">
                      Manejos Registrados
                    </span>
                    <p className="mt-2 text-2xl font-black text-emerald-700">
                      {manejos.length}
                    </p>
                  </div>
                </div>

                <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sprout className="h-5 w-5 text-[#27633b]" />
                      <h2 className="text-base font-extrabold text-slate-900">
                        Plantas da Quadra ({plantas.length})
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#27633b]">
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Área sob sua responsabilidade</span>
                    </span>
                  </div>

                  {plantas.length === 0 ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                      <p className="text-xs font-semibold text-slate-600">
                        Nenhuma planta individual cadastrada nesta quadra até o momento.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {plantas.map((planta) => (
                        <div
                          key={planta.id}
                          className="rounded-2xl border border-slate-100 bg-slate-50 p-4 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#27633b]">
                                {planta.codigo}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  planta.estado === 'ativa'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {planta.estado}
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-bold text-slate-800">
                              {planta.cultura}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Fileira {planta.linha + 1} &bull; Posição {planta.coluna + 1}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'manejos' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Plus className="h-4 w-4 text-[#27633b]" />
                    <span>Registrar Manejo</span>
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Registre atividades práticas de campo executadas ou planejadas nesta quadra.
                  </p>

                  <form onSubmit={(e) => void handleCriarManejo(e)} className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="aluno-manejo-tipo"
                        className="block text-xs font-bold text-slate-600"
                      >
                        Tipo de Manejo
                      </label>
                      <select
                        id="aluno-manejo-tipo"
                        value={tipoManejo}
                        onChange={(e) => setTipoManejo(e.target.value as TipoManejoPomar)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                      >
                        {(Object.keys(TIPO_MANEJO_LABEL) as TipoManejoPomar[]).map((tipo) => (
                          <option key={tipo} value={tipo}>
                            {TIPO_MANEJO_LABEL[tipo]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="aluno-manejo-situacao"
                        className="block text-xs font-bold text-slate-600"
                      >
                        Situação
                      </label>
                      <select
                        id="aluno-manejo-situacao"
                        value={situacaoManejo}
                        onChange={(e) =>
                          setSituacaoManejo(e.target.value as SituacaoManejoPomar)
                        }
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                      >
                        {(Object.keys(SITUACAO_MANEJO_LABEL) as SituacaoManejoPomar[]).map(
                          (sit) => (
                            <option key={sit} value={sit}>
                              {SITUACAO_MANEJO_LABEL[sit]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    {plantasAtivas.length > 0 && (
                      <div>
                        <label
                          htmlFor="aluno-manejo-planta"
                          className="block text-xs font-bold text-slate-600"
                        >
                          Planta (opcional)
                        </label>
                        <select
                          id="aluno-manejo-planta"
                          value={plantaSelecionadaId}
                          onChange={(e) => setPlantaSelecionadaId(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                        >
                          <option value="">Toda a quadra</option>
                          {plantasAtivas.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.codigo} — {p.cultura} (F{p.linha + 1}/P{p.coluna + 1})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="aluno-manejo-descricao"
                        className="block text-xs font-bold text-slate-600"
                      >
                        Descrição da Atividade
                      </label>
                      <textarea
                        id="aluno-manejo-descricao"
                        rows={3}
                        value={descricaoManejo}
                        onChange={(e) => setDescricaoManejo(e.target.value)}
                        placeholder="Ex: Poda de limpeza e aplicação de cobertura morta."
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                      />
                    </div>

                    {erroManejo && (
                      <p role="alert" className="text-xs font-semibold text-red-600">
                        {erroManejo}
                      </p>
                    )}
                    {sucessoManejo && (
                      <p role="status" className="text-xs font-semibold text-emerald-700">
                        {sucessoManejo}
                      </p>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      fullWidth
                      isLoading={salvandoManejo}
                    >
                      Salvar Manejo
                    </Button>
                  </form>
                </section>

                <section className="lg:col-span-2 rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm space-y-4">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Atividades Registradas ({manejos.length})
                  </h2>

                  {manejos.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <p className="text-xs font-semibold text-slate-600">
                        Nenhum manejo registrado nesta quadra ainda.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {manejos.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-2xl border border-slate-100 bg-slate-50 p-4 flex flex-wrap items-start justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#1a4428]">
                                {TIPO_MANEJO_LABEL[m.tipo]}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#27633b]" />
                                {SITUACAO_MANEJO_LABEL[m.situacao]}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-slate-800">{m.descricao}</p>
                            <p className="text-xs text-slate-500">
                              Registrado por: {m.responsavelNome}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <div className="flex items-center gap-1 text-xs text-slate-400">
                              <Calendar className="h-3.5 w-3.5" />
                              <span>{new Date(m.realizadoEm).toLocaleDateString('pt-BR')}</span>
                            </div>

                            {meuUsuarioId && m.responsavelId === meuUsuarioId && (
                              confirmandoExclusaoId === m.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleExcluirManejo(m.id)}
                                    disabled={excluindoId === m.id}
                                    className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-60 transition cursor-pointer"
                                  >
                                    {excluindoId === m.id ? 'Apagando...' : 'Confirmar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmandoExclusaoId(null)}
                                    disabled={excluindoId === m.id}
                                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmandoExclusaoId(m.id)}
                                  aria-label={`Apagar manejo ${TIPO_MANEJO_LABEL[m.tipo]}`}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Apagar</span>
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'historico' && (
              <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm space-y-4">
                <h2 className="text-base font-extrabold text-slate-900">
                  Linha do Tempo da Área ({manejos.length})
                </h2>
                {manejos.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Ainda não há eventos registrados no histórico desta quadra.
                  </p>
                ) : (
                  <ol className="relative border-l-2 border-emerald-100 ml-3 space-y-5">
                    {manejos.map((m) => (
                      <li key={m.id} className="ml-5">
                        <span className="absolute -left-2 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#27633b] ring-4 ring-white" />
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#27633b]">
                            {TIPO_MANEJO_LABEL[m.tipo]}
                          </span>
                          <span className="text-slate-400">&bull;</span>
                          <span className="font-semibold text-slate-600">
                            {SITUACAO_MANEJO_LABEL[m.situacao]}
                          </span>
                          <span className="text-slate-400">&bull;</span>
                          <span className="text-slate-500">
                            {new Date(m.realizadoEm).toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-800">{m.descricao}</p>
                        <p className="text-xs text-slate-500">Responsável: {m.responsavelNome}</p>
                      </li>
                    ))}
                  </ol>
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
