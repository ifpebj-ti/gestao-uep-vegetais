import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  LogOut,
} from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../../../components/Button';
import { useAuth } from '../../../contexts/AuthContext';
import { ApiError } from '../../../services/apiClient';
import {
  isCodigoTurmaValido,
  normalizarCodigoTurma,
  turmaService,
} from '../../../services/turmaService';

function destinoPorUepAluno(uep?: string | null): string | null {
  if (uep === 'fruticultura') return '/fruticultura/aluno/pomar';
  if (uep === 'olericultura') return '/olericultura/aluno/mapa';
  return null;
}

function mapearErroOnboarding(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return 'Código de turma não encontrado ou expirado. Confira o código com o professor.';
    }
    if (err.status === 403) {
      return 'Você não tem permissão para ingressar nesta turma.';
    }
    if (err.status === 400 || err.status === 422) {
      return err.message || 'Código de turma inválido. Informe os 8 caracteres fornecidos pelo professor.';
    }
    return err.message || 'Não foi possível concluir o ingresso na turma.';
  }
  return err instanceof Error ? err.message : 'Falha ao validar o código da turma.';
}

/**
 * Fluxo mínimo de onboarding para estudantes autenticados cuja UEP ainda não foi confirmada
 * pelo servidor (`user.uep == null`).
 *
 * REQUISITOS APPSEC (Issue #247):
 * 1. Não permite seleção manual de UEP pelo cliente.
 * 2. Envia o código para `POST /api/turmas/entrar`.
 * 3. Reconsulta `GET /api/auth/me` via `refreshSession()` para obter a UEP autoritativa do backend.
 * 4. Redireciona exclusivamente para a área correspondente à UEP confirmada pelo servidor.
 */
export const AlunoOnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, refreshSession } = useAuth();

  const [codigo, setCodigo] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  useEffect(() => {
    const destinoExistente = destinoPorUepAluno(user?.uep);
    if (destinoExistente) {
      navigate(destinoExistente, { replace: true });
    }
  }, [user?.uep, navigate]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErro(null);
    setSucesso(null);

    const limpo = normalizarCodigoTurma(codigo);
    if (!limpo) {
      setErro('Informe o código da turma fornecido pelo professor.');
      return;
    }

    if (!isCodigoTurmaValido(limpo)) {
      setErro('O código da turma deve conter exatamente 8 letras ou números.');
      return;
    }

    setCarregando(true);
    try {
      const turma = await turmaService.entrarPorCodigo(limpo);
      setSucesso(`Turma ${turma.nome} vinculada. Confirmando acesso no servidor...`);

      const sessaoAtualizada = refreshSession ? await refreshSession() : null;
      const destino = destinoPorUepAluno(sessaoAtualizada?.uep);

      if (!destino) {
        setSucesso(null);
        setErro(
          'Não foi possível confirmar sua UEP junto ao servidor após o ingresso na turma. Tente novamente.'
        );
        return;
      }

      navigate(destino, { replace: true });
    } catch (err: unknown) {
      setSucesso(null);
      setErro(mapearErroOnboarding(err));
    } finally {
      setCarregando(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AuthLayout>
      <div className="text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e8efdf] text-[#27633b] ring-8 ring-[#e8efdf]/40">
          <GraduationCap className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#658342]">
          Primeiro acesso discente
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#26352a]">
          Ingresse na sua turma
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Olá, <strong>{user?.nome || 'Estudante'}</strong>. Informe o código de 8 caracteres
          fornecido pelo seu professor para liberar o acesso à sua UEP.
        </p>
      </div>

      {erro && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{erro}</span>
        </div>
      )}

      {sucesso && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{sucesso}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div>
          <label
            htmlFor="onboarding-codigo-turma"
            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Código da turma
          </label>
          <div className="relative mt-1.5">
            <KeyRound
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="onboarding-codigo-turma"
              name="codigoTurma"
              type="text"
              maxLength={8}
              autoComplete="off"
              value={codigo}
              disabled={carregando}
              onChange={(event) =>
                setCodigo(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
              }
              placeholder="Ex: A1B2C3D4"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 text-center font-mono text-base font-bold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:normal-case placeholder:text-slate-400 focus:border-[#27633b] focus:bg-white focus:outline-hidden disabled:opacity-60"
            />
          </div>
          <p className="mt-1.5 text-center text-[11px] text-slate-400">
            Sua UEP será confirmada automaticamente pelo servidor após o vínculo com a turma.
          </p>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          isLoading={carregando}
          rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
        >
          Entrar na turma
        </Button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-4 text-center">
        <button
          type="button"
          onClick={handleLogout}
          disabled={carregando}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-red-600 disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sair da conta</span>
        </button>
      </div>
    </AuthLayout>
  );
};
