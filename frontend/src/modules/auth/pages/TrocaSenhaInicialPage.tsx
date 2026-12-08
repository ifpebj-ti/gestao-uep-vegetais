import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, KeyRound } from 'lucide-react';
import { Button } from '../../../components/Button';
import { useAuth } from '../../../contexts/AuthContext';
import { AuthLayout } from '../components/AuthLayout';
import { authService } from '../../../services/authService';

export const TrocaSenhaInicialPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  if (!user?.trocaSenhaObrigatoria) {
    return <Navigate to="/login" replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErro(null);
    if (novaSenha.length < 6 || novaSenha !== confirmacao) {
      setErro(novaSenha.length < 6 ? 'A nova senha deve ter ao menos 6 caracteres.' : 'As senhas não coincidem.');
      return;
    }
    setCarregando(true);
    try {
      await authService.changeInitialPassword(senhaAtual, novaSenha, confirmacao);
      logout();
      navigate('/login', { replace: true, state: { passwordChanged: true } });
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível trocar a senha.');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <AuthLayout>
      <main className="mx-auto flex min-h-[70vh] w-full max-w-md items-center px-4 py-10">
        <section className="w-full rounded-2xl border border-[#d9dfd2] bg-white p-7 shadow-xl">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e9f3e9] text-[#27633b]">
            <KeyRound aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-[#183b2a]">Crie sua senha pessoal</h1>
          <p className="mt-2 text-sm text-gray-600">
            Esta credencial inicial é temporária. Troque-a antes de continuar usando o sistema.
          </p>
          <form className="mt-6 space-y-4" onSubmit={submit}>
            <label className="block text-sm font-medium text-gray-700">
              Senha atual
              <input required autoComplete="current-password" type="password" value={senhaAtual} onChange={e => setSenhaAtual(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Nova senha
              <input required minLength={6} maxLength={72} autoComplete="new-password" type="password" value={novaSenha} onChange={e => setNovaSenha(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Confirme a nova senha
              <input required minLength={6} maxLength={72} autoComplete="new-password" type="password" value={confirmacao} onChange={e => setConfirmacao(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
            </label>
            {erro && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={18} />{erro}</p>}
            <Button type="submit" disabled={carregando} className="w-full">
              {carregando ? 'Salvando...' : 'Trocar senha e continuar'}
            </Button>
          </form>
        </section>
      </main>
    </AuthLayout>
  );
};
