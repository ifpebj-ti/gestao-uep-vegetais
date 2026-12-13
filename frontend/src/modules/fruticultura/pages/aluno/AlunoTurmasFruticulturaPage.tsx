import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Apple,
  ArrowRight,
  GraduationCap,
  KeyRound,
  Menu,
  Plus,
  RefreshCw,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { TurmaApi, turmaService } from '../../../../services/turmaService';
import { QuadraPomarApi } from '../../../../types/fruticultura';

interface TurmasErrorState {
  status?: number;
  message: string;
}

export const AlunoTurmasFruticulturaPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const isAlunoFruticultura =
    user?.role === 'ALUNO' && user?.uep === 'fruticultura';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [turmas, setTurmas] = useState<TurmaApi[]>([]);
  const [areas, setAreas] = useState<QuadraPomarApi[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<TurmasErrorState | null>(null);

  const [modalAberto, setModalAberto] = useState(false);
  const [codigoTurma, setCodigoTurma] = useState('');
  const [entrando, setEntrando] = useState(false);
  const [erroModal, setErroModal] = useState<string | null>(null);

  const carregarDados = useCallback(async () => {
    if (!isAlunoFruticultura) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const [turmasRes, quadrasRes] = await Promise.all([
        turmaService.listarTurmasApi(),
        fruticulturaService.listarQuadras().catch(() => [] as QuadraPomarApi[]),
      ]);
      if (reqId !== requestIdRef.current) return;

      setTurmas(turmasRes.filter((t) => t.uep === 'fruticultura'));
      setAreas(
        quadrasRes.filter((q) => q.tipo !== 'equipamento' && q.responsaveis.length > 0)
      );
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      setTurmas([]);
      setAreas([]);
      setErrorState({
        status: err instanceof ApiError ? err.status : undefined,
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar suas turmas de Fruticultura.',
      });
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [isAlunoFruticultura]);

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

  const handleEntrarTurma = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModal(null);

    const codigoNormalizado = codigoTurma.trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(codigoNormalizado)) {
      setErroModal('Informe um código válido com 8 caracteres alfanuméricos.');
      return;
    }

    setEntrando(true);
    try {
      await turmaService.entrarPorCodigoApi(codigoNormalizado);
      setCodigoTurma('');
      setModalAberto(false);
      await carregarDados();
    } catch (err: unknown) {
      setErroModal(
        err instanceof Error
          ? err.message
          : 'Não foi possível vincular sua conta à turma informada.'
      );
    } finally {
      setEntrando(false);
    }
  };

  const totalPosicoes = areas.reduce((acc, a) => acc + a.colunas * a.linhas, 0);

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
              Minhas Turmas &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-900/10 bg-gradient-to-br from-white via-emerald-50/30 to-emerald-100/30 p-6 sm:p-8 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#1a4428]">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Portal do Discente &bull; Pomar Experimental</span>
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Minhas Turmas de Fruticultura
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
              Acompanhe suas turmas matriculadas, acesse as áreas produtivas sob sua
              responsabilidade e registre atividades de manejo no Pomar.
            </p>
          </div>

          {turmas.length > 0 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setErroModal(null);
                setCodigoTurma('');
                setModalAberto(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Entrar em Turma
            </Button>
          )}
        </section>

        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="text-sm font-bold text-slate-800">
              Carregando suas turmas de Fruticultura...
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
                ? 'Acesso negado às turmas'
                : 'Não foi possível carregar suas turmas'}
            </h2>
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

        {!isLoading && !errorState && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                <span className="text-xs font-bold uppercase text-slate-500">
                  Turmas Vinculadas
                </span>
                <p className="mt-2 text-2xl font-black text-[#27633b]">{turmas.length}</p>
              </div>
              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                <span className="text-xs font-bold uppercase text-slate-500">
                  Minhas Áreas no Pomar
                </span>
                <p className="mt-2 text-2xl font-black text-slate-900">{areas.length}</p>
              </div>
              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                <span className="text-xs font-bold uppercase text-slate-500">
                  Posições de Cultivo
                </span>
                <p className="mt-2 text-2xl font-black text-emerald-700">{totalPosicoes}</p>
              </div>
            </div>

            {turmas.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-emerald-900/20 bg-white p-12 text-center shadow-xs">
                <Users className="mx-auto h-12 w-12 text-slate-300" />
                <h2 className="mt-3 text-base font-bold text-slate-700">
                  Você ainda não está matriculado em nenhuma turma de Fruticultura
                </h2>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  Solicite o código de 8 caracteres ao docente responsável pela disciplina e clique
                  em &ldquo;Informar Código da Turma&rdquo; para vincular sua conta.
                </p>
                <div className="mt-5 flex justify-center">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setErroModal(null);
                      setCodigoTurma('');
                      setModalAberto(true);
                    }}
                    leftIcon={<KeyRound className="h-4 w-4" />}
                  >
                    Informar Código da Turma
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {turmas.map((turma) => (
                  <div
                    key={turma.id}
                    className="flex flex-col justify-between rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm hover:shadow-md transition"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#27633b]">
                          {turma.codigo}
                        </span>
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                          {turma.anoSemestre}
                        </span>
                      </div>

                      <h2 className="mt-3 text-lg font-extrabold text-slate-900">{turma.nome}</h2>
                      <p className="mt-1 text-xs text-slate-600">
                        Docente:{' '}
                        <strong className="text-slate-800">{turma.professorNome}</strong>
                      </p>

                      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                        <Users className="h-3.5 w-3.5 text-[#27633b]" />
                        <span>
                          {turma.quantidadeAlunos}{' '}
                          {turma.quantidadeAlunos === 1 ? 'aluno matriculado' : 'alunos matriculados'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 pt-3 border-t border-slate-100">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        fullWidth
                        onClick={() => navigate(`/fruticultura/aluno/turmas/${turma.id}`)}
                        rightIcon={<ArrowRight className="h-4 w-4" />}
                      >
                        Ver Detalhes da Turma
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {modalAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-entrar-turma-titulo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 id="modal-entrar-turma-titulo" className="text-lg font-bold text-slate-900">
                Entrar em Turma
              </h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                aria-label="Fechar modal"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleEntrarTurma(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="codigo-turma-input"
                  className="block text-xs font-bold text-slate-600"
                >
                  Código da Turma (8 caracteres)
                </label>
                <input
                  id="codigo-turma-input"
                  type="text"
                  maxLength={8}
                  value={codigoTurma}
                  onChange={(e) => setCodigoTurma(e.target.value.toUpperCase())}
                  placeholder="Ex: FRUT2026"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-sm uppercase tracking-widest focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>

              {erroModal && (
                <p role="alert" className="text-xs font-semibold text-red-600">
                  {erroModal}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalAberto(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={entrando}>
                  Confirmar Ingresso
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
