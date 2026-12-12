import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Plus,
  Copy,
  CheckCircle2,
  Calendar,
  Apple,
  X,
  AlertCircle,
  ShieldAlert,
  KeyRound,
  ArrowRight,
  Menu,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../../../../components/Button';
import { BackButton } from '../../../../components/BackButton';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import {
  TurmaApi,
  obterAnoSemestreAtual,
  turmaService,
} from '../../../../services/turmaService';
import { ApiError } from '../../../../services/apiClient';
import { useAuth } from '../../../../contexts/AuthContext';

interface TurmasErrorState {
  status?: number;
  message: string;
}

export const TurmasFruticulturaPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const requestIdRef = useRef(0);
  const copiadoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isProfessorFruticultura =
    user?.role === 'PROFESSOR' && user?.uep === 'fruticultura';

  const [turmas, setTurmas] = useState<TurmaApi[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<TurmasErrorState | null>(null);
  const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [modalNovaTurma, setModalNovaTurma] = useState(false);
  const [nomeTurma, setNomeTurma] = useState('');
  const [anoSemestre, setAnoSemestre] = useState(() => obterAnoSemestreAtual());
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);

  const carregarTurmas = useCallback(async () => {
    if (!isProfessorFruticultura) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const resposta = await turmaService.listarTurmasApi();
      if (reqId !== requestIdRef.current) return;

      // Isolamento defensivo na UI: exibe exclusivamente turmas da UEP Fruticultura
      const daUep = resposta.filter((t) => t.uep === 'fruticultura');
      setTurmas(daUep);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setTurmas([]);
      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          status: 403,
          message:
            err.message ||
            'Você não possui permissão para consultar as turmas da UEP Fruticultura.',
        });
      } else {
        setErrorState({
          status: err instanceof ApiError ? err.status : undefined,
          message:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar as turmas do servidor.',
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [isProfessorFruticultura]);

  useEffect(() => {
    void carregarTurmas();
    return () => {
      requestIdRef.current++;
      if (copiadoTimerRef.current) {
        clearTimeout(copiadoTimerRef.current);
      }
    };
  }, [carregarTurmas]);

  if (!isProfessorFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  const handleAbrirModalNovaTurma = () => {
    setErroModal(null);
    setNomeTurma('');
    setAnoSemestre(obterAnoSemestreAtual());
    setModalNovaTurma(true);
  };

  const handleCopiarCodigo = async (codigo: string, id: string) => {
    try {
      await navigator.clipboard?.writeText?.(codigo);
    } catch {
      // Ambientes sem suporte à Clipboard API não devem interromper a interação
    }
    setCopiadoId(id);
    if (copiadoTimerRef.current) clearTimeout(copiadoTimerRef.current);
    copiadoTimerRef.current = setTimeout(() => setCopiadoId(null), 2500);
  };

  const handleCriarTurma = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModal(null);

    const nome = nomeTurma.trim();
    const semestre = anoSemestre.trim();

    if (!nome) {
      setErroModal('Por favor, informe o nome ou disciplina da turma.');
      return;
    }
    if (!semestre) {
      setErroModal('Por favor, informe o ano e semestre da turma (ex: 2026.2).');
      return;
    }

    setIsSubmitting(true);
    try {
      const criada = await turmaService.criarTurmaApi({
        nome,
        anoSemestre: semestre,
      });

      setTurmas((prev) => [criada, ...prev.filter((t) => t.id !== criada.id)]);
      setErrorState(null);
      setSucessoMsg(
        `Turma "${criada.nome}" criada com sucesso. Código de acesso: ${criada.codigo}.`
      );
      setNomeTurma('');
      setAnoSemestre(obterAnoSemestreAtual());
      setModalNovaTurma(false);
    } catch (err: unknown) {
      setErroModal(
        err instanceof Error ? err.message : 'Falha ao cadastrar turma no servidor.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 pb-16 font-sans">
      {/* Top Header & Navigation (mesmo padrão visual de Minhas Turmas da Olericultura) */}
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
              Minhas Turmas &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        {/* Banner Principal */}
        <section className="rounded-3xl border border-emerald-900/10 bg-gradient-to-br from-white via-emerald-50/30 to-emerald-100/30 p-6 sm:p-8 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#1a4428]">
              <Users className="h-3.5 w-3.5" />
              <span>Docente &bull; Pomar Experimental</span>
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Minhas Turmas &amp; Códigos de Acesso
            </h1>
          </div>

          <div className="mt-5 rounded-2xl border border-emerald-900/10 bg-white/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#27633b] text-white shadow-sm">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#174b32]">
                  Como funciona o acesso dos alunos ao Pomar?
                </h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-3xl">
                  Ao cadastrar uma turma, o servidor gera automaticamente um{' '}
                  <strong>código único de 8 caracteres</strong> vinculado à sua disciplina na UEP
                  Fruticultura. Compartilhe esse código com os estudantes para que ingressem na
                  turma pela conta institucional autenticada.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Feedback de criação com sucesso */}
        {sucessoMsg && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#27633b]" />
              <span>{sucessoMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSucessoMsg(null)}
              aria-label="Fechar aviso de sucesso"
              className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Listagem de Turmas */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#27633b]" />
              <h2 className="text-lg font-bold text-slate-900">
                Turmas Ativas ({turmas.length})
              </h2>
            </div>

            {!isLoading && !errorState && turmas.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleAbrirModalNovaTurma}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Nova Turma
                </Button>
              </div>
            )}
          </div>

          {isLoading && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
            >
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
              <div>
                <p className="text-sm font-bold text-slate-800">Carregando turmas do Pomar...</p>
                <p className="mt-1 text-xs text-slate-500">
                  Consultando as turmas vinculadas à sua conta docente no servidor.
                </p>
              </div>
            </div>
          )}

          {!isLoading && errorState && (
            <div
              role="alert"
              className="mx-auto max-w-lg rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm"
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
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {errorState.status === 403
                  ? 'Acesso negado às turmas de Fruticultura'
                  : 'Não foi possível carregar suas turmas'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{errorState.message}</p>
              <div className="mt-5 flex justify-center">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void carregarTurmas()}
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                >
                  Tentar novamente
                </Button>
              </div>
            </div>
          )}

          {!isLoading && !errorState && turmas.length === 0 && (
            <div className="rounded-3xl border border-dashed border-emerald-900/20 bg-white p-12 text-center shadow-xs">
              <Users className="mx-auto h-12 w-12 text-slate-300" />
              <h3 className="mt-3 text-base font-bold text-slate-700">
                Nenhuma turma cadastrada no momento
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Crie sua primeira turma de Fruticultura para gerar o código de acesso dos alunos.
              </p>
              <div className="mt-5">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handleAbrirModalNovaTurma}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Criar Turma Agora
                </Button>
              </div>
            </div>
          )}

          {!isLoading && !errorState && turmas.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {turmas.map((turma) => {
                const labelAlunos =
                  turma.quantidadeAlunos === 1
                    ? '1 aluno vinculado'
                    : `${turma.quantidadeAlunos} alunos vinculados`;

                return (
                  <div
                    key={turma.id}
                    className="flex flex-col justify-between rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm hover:shadow-md transition"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => navigate(`/fruticultura/professor/turmas/${turma.id}`)}
                          className="cursor-pointer group flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#27633b]">
                              Pomar / Fruticultura
                            </span>
                            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                              Semestre {turma.anoSemestre}
                            </span>
                          </div>
                          <h3 className="mt-2 text-base font-extrabold text-slate-900 leading-snug group-hover:text-[#27633b] transition">
                            {turma.nome}
                          </h3>
                        </button>
                      </div>

                      {/* Destaque do Código de Acesso */}
                      <div className="mt-4 flex items-center justify-between rounded-2xl border border-emerald-200/70 bg-emerald-50/60 p-3.5">
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                            Código de Acesso dos Alunos
                          </span>
                          <span className="text-xl font-extrabold font-mono tracking-wider text-[#27633b]">
                            {turma.codigo}
                          </span>
                        </div>

                        <Button
                          type="button"
                          variant={copiadoId === turma.id ? 'primary' : 'outline'}
                          size="sm"
                          onClick={() => void handleCopiarCodigo(turma.codigo, turma.id)}
                          leftIcon={
                            copiadoId === turma.id ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )
                          }
                        >
                          {copiadoId === turma.id ? 'Copiado!' : 'Copiar'}
                        </Button>
                      </div>

                      {/* Metadados da turma confirmados pelo servidor */}
                      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">{labelAlunos}</span>
                        <span className="text-slate-300">&bull;</span>
                        <span>Docente: {turma.professorNome}</span>
                      </div>
                    </div>

                    {/* Ações e Rodapé */}
                    <div className="mt-5 space-y-3 pt-3 border-t border-slate-100">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        fullWidth
                        onClick={() => navigate(`/fruticultura/professor/turmas/${turma.id}`)}
                        leftIcon={<Users className="h-4 w-4" />}
                        rightIcon={<ArrowRight className="h-4 w-4" />}
                      >
                        Ver Detalhes ({turma.quantidadeAlunos})
                      </Button>

                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>
                            Criada em {new Date(turma.criadaEm).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <span className="font-semibold text-emerald-700">Sincronizada com a API</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Modal: Criar Nova Turma */}
      {modalNovaTurma && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-nova-turma-fruti-titulo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-[#27633b]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="modal-nova-turma-fruti-titulo"
                    className="text-lg font-bold text-slate-900"
                  >
                    Cadastrar Nova Turma
                  </h3>
                  <p className="text-xs text-slate-400">
                    Um código de acesso de 8 caracteres será gerado pelo servidor
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalNovaTurma(false)}
                aria-label="Fechar modal de criação de turma"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {erroModal && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{erroModal}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleCriarTurma(e)} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="fruticultura-turma-nome"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  Nome da Turma / Disciplina
                </label>
                <input
                  id="fruticultura-turma-nome"
                  type="text"
                  maxLength={120}
                  value={nomeTurma}
                  onChange={(e) => setNomeTurma(e.target.value)}
                  placeholder="Ex: Fruticultura Geral"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>

              <div>
                <label
                  htmlFor="fruticultura-turma-semestre"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  Ano / Semestre
                </label>
                <input
                  id="fruticultura-turma-semestre"
                  type="text"
                  maxLength={20}
                  value={anoSemestre}
                  onChange={(e) => setAnoSemestre(e.target.value)}
                  placeholder="Ex: 2026.2"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="rounded-xl border border-emerald-900/10 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-slate-600">
                <span className="font-bold text-[#27633b]">UEP associada pelo servidor:</span>{' '}
                Fruticultura (Pomar Experimental)
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalNovaTurma(false)}
                  disabled={isSubmitting}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isSubmitting}
                >
                  Criar Turma
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
