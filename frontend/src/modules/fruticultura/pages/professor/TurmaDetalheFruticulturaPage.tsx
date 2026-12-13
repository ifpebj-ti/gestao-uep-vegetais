import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Users,
  Copy,
  CheckCircle2,
  Calendar,
  ArrowLeft,
  AlertCircle,
  ShieldAlert,
  RefreshCw,
  Info,
  Apple,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { useAuth } from '../../../../contexts/AuthContext';
import { turmaService, TurmaApi } from '../../../../services/turmaService';
import { ApiError } from '../../../../services/apiClient';

interface DetalheErrorState {
  status?: number;
  message: string;
}

export const TurmaDetalheFruticulturaPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const requestIdRef = useRef(0);
  const copiadoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isProfessorFruticultura =
    user?.role === 'PROFESSOR' && user?.uep === 'fruticultura';

  const [turma, setTurma] = useState<TurmaApi | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<DetalheErrorState | null>(null);
  const [copiado, setCopiado] = useState(false);

  const carregarTurma = useCallback(async () => {
    if (!isProfessorFruticultura || !id) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const turmas = await turmaService.listarTurmasApi();
      if (reqId !== requestIdRef.current) return;

      const encontrada =
        turmas.find((t) => t.id === id && t.uep === 'fruticultura') ?? null;
      setTurma(encontrada);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;

      setTurma(null);
      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          status: 403,
          message:
            err.message ||
            'Você não possui permissão para visualizar esta turma de Fruticultura.',
        });
      } else {
        setErrorState({
          status: err instanceof ApiError ? err.status : undefined,
          message:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os detalhes da turma.',
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [id, isProfessorFruticultura]);

  useEffect(() => {
    void carregarTurma();
    return () => {
      requestIdRef.current++;
      if (copiadoTimerRef.current) {
        clearTimeout(copiadoTimerRef.current);
      }
    };
  }, [carregarTurma]);

  if (!isProfessorFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  const handleCopiarCodigo = async () => {
    if (!turma) return;
    try {
      await navigator.clipboard?.writeText?.(turma.codigo);
    } catch {
      // Clipboard indisponível no ambiente
    }
    setCopiado(true);
    if (copiadoTimerRef.current) clearTimeout(copiadoTimerRef.current);
    copiadoTimerRef.current = setTimeout(() => setCopiado(false), 2500);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f4f1e7] flex items-center justify-center p-4">
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center gap-4 text-center"
        >
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
          <p className="text-sm font-semibold text-[#27633b]">Carregando detalhes da turma...</p>
        </div>
      </div>
    );
  }

  if (errorState) {
    return (
      <div className="min-h-screen bg-[#f4f1e7] flex items-center justify-center p-4">
        <div
          role="alert"
          className="max-w-md w-full rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm"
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
          <h1 className="mt-4 text-xl font-extrabold text-slate-900">
            {errorState.status === 403
              ? 'Acesso negado à turma'
              : 'Erro ao carregar turma'}
          </h1>
          <p className="mt-2 text-xs text-slate-600">{errorState.message}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void carregarTurma()}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              Tentar novamente
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate('/fruticultura/professor/turmas')}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Voltar para Minhas Turmas
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!turma) {
    return (
      <div className="min-h-screen bg-[#f4f1e7] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-4 text-xl font-extrabold text-slate-900">Turma não encontrada</h1>
          <p className="mt-2 text-xs text-slate-500">
            A turma solicitada não existe, pertence a outro docente ou não está vinculada à UEP
            Fruticultura.
          </p>
          <div className="mt-6">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => navigate('/fruticultura/professor/turmas')}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Voltar para Minhas Turmas
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f1e7] text-slate-800 font-sans pb-16">
      {/* Header Superior */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-emerald-950/10 bg-white/90 px-4 backdrop-blur-md sm:px-6 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <BackButton to="/fruticultura/professor/turmas" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-extrabold text-slate-900 text-base sm:text-lg truncate">
                {turma.nome}
              </h1>
              <span className="rounded-full bg-[#27633b]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#27633b]">
                Pomar / Fruticultura
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              Semestre {turma.anoSemestre} &bull; Código: <strong>{turma.codigo}</strong>
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void carregarTurma()}
          leftIcon={<RefreshCw className="h-4 w-4" />}
        >
          Atualizar
        </Button>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Painel Resumo */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Código de Acesso */}
          <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">
                Código de Acesso dos Alunos
              </span>
              <p className="mt-2 text-3xl font-extrabold font-mono tracking-wider text-[#27633b]">
                {turma.codigo}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Compartilhe este código com os alunos da disciplina para ingresso no Pomar.
              </p>
            </div>
            <div className="mt-4">
              <Button
                type="button"
                variant={copiado ? 'primary' : 'outline'}
                size="sm"
                fullWidth
                onClick={() => void handleCopiarCodigo()}
                leftIcon={
                  copiado ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />
                }
              >
                {copiado ? 'Código Copiado!' : 'Copiar Código'}
              </Button>
            </div>
          </div>

          {/* Quantidade de Alunos */}
          <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Alunos Vinculados
              </span>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">
                {turma.quantidadeAlunos}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Total confirmado pelo backend para esta turma.
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1.5 text-xs text-emerald-700 font-bold">
              <Users className="h-4 w-4" />
              <span>Turma ativa no semestre {turma.anoSemestre}</span>
            </div>
          </div>

          {/* Dados da Disciplina & UEP */}
          <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Identificação da Turma
              </span>
              <p className="mt-2 text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Apple className="h-4 w-4 text-[#27633b]" />
                <span>UEP Fruticultura</span>
              </p>
              <p className="mt-2 text-xs text-slate-600">
                Docente: <strong>{turma.professorNome}</strong>
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              <span>Criada em {new Date(turma.criadaEm).toLocaleDateString('pt-BR')}</span>
            </div>
          </div>
        </div>

        {/* Estado dos Discentes Vinculados */}
        <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#27633b]" />
              <h2 className="text-base font-extrabold text-slate-900">
                Discentes Vinculados ({turma.quantidadeAlunos})
              </h2>
            </div>
          </div>

          <div
            role="note"
            className="flex items-start gap-3 rounded-2xl border border-emerald-900/10 bg-emerald-50/40 p-4 text-xs text-slate-700"
          >
            <Info className="h-4 w-4 shrink-0 text-[#27633b] mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-slate-900">
                Consulta detalhada de discentes ainda não disponível na API
              </p>
              <p className="leading-relaxed text-slate-600">
                Atualmente o servidor retorna o total de alunos vinculados ({turma.quantidadeAlunos}
                ). A listagem nominal de estudantes, a desvinculação individual e a exclusão da
                turma dependem de endpoints específicos no backend e não são simuladas no navegador.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
