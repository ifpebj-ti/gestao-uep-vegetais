import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { Button } from '../../../components/Button';
import { Input } from '../../../components/Input';
import { useAuth } from '../../../contexts/AuthContext';
import { useUep } from '../../../contexts/UepContext';

interface ChallengeLocationState {
  challengeToken?: string;
  returnTo?: { from?: { pathname?: string } };
}

function dashboardPath(role?: string, uep?: string): string {
  if (role === 'ADMIN') return '/admin';
  if (uep === 'fruticultura') {
    return role === 'ALUNO' ? '/fruticultura/aluno/pomar' : '/fruticultura/professor/pomar';
  }
  return role === 'ALUNO' ? '/olericultura/aluno/mapa' : '/olericultura/professor/mapa';
}

export const MfaChallengePage: React.FC = () => {
  const { completeMfaLogin } = useAuth();
  const { setSelectedUep, clearSelectedUep } = useUep();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as ChallengeLocationState | null;
  const challengeToken = state?.challengeToken;
  const returnPath = state?.returnTo?.from?.pathname;
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!challengeToken) {
      setError('Desafio de autenticação ausente ou expirado. Inicie o login novamente.');
      return;
    }
    if (!code.trim()) {
      setError('Informe o código do autenticador ou um código de recuperação.');
      return;
    }
    setIsLoading(true);
    try {
      const user = await completeMfaLogin(challengeToken, code.trim());
      if (user.uep === 'olericultura' || user.uep === 'fruticultura') {
        setSelectedUep(user.uep);
      } else {
        clearSelectedUep();
      }
      const destino = returnPath && returnPath !== '/login' && returnPath !== '/mfa-challenge'
        ? returnPath
        : dashboardPath(user.role, user.uep);
      navigate(destino, { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível validar o código.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f1e7] px-4 py-10">
      <main className="w-full max-w-md rounded-3xl border border-emerald-950/10 bg-white p-7 shadow-xl sm:p-9">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#27633b]">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-center text-2xl font-extrabold text-slate-900">Verificação em duas etapas</h1>
        <p className="mt-2 text-center text-sm leading-6 text-slate-600">
          Digite o código de seis dígitos do seu aplicativo autenticador ou um código de recuperação.
        </p>

        {error && (
          <div role="alert" className="mt-6 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={submit} className="mt-6 space-y-5">
          <Input
            id="mfa-code"
            name="code"
            type="text"
            label="Código de verificação"
            placeholder="000000 ou XXXX-XXXX-XXXX-XXXX"
            autoComplete="one-time-code"
            autoFocus
            maxLength={24}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            disabled={isLoading}
          />
          <Button type="submit" variant="primary" size="lg" fullWidth isLoading={isLoading}>
            Confirmar e entrar
          </Button>
          <button
            type="button"
            onClick={() => navigate('/login', { replace: true })}
            className="w-full text-sm font-semibold text-slate-600 hover:text-[#27633b]"
          >
            Voltar ao login
          </button>
        </form>
      </main>
    </div>
  );
};
