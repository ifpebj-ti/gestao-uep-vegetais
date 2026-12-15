import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Apple, CheckCircle2, Copy, Menu, ShieldCheck, Sprout } from 'lucide-react';
import { BackButton } from '../../../components/BackButton';
import { Button } from '../../../components/Button';
import { Input } from '../../../components/Input';
import { APP_CONFIG } from '../../../config/constants';
import { authService, MfaSetupResponse } from '../../../services/authService';
import { useAuth } from '../../../contexts/AuthContext';
import { PomarMenu } from '../../fruticultura/components/PomarMenu';
import { TerrariumMenu } from '../../olericultura/components/TerrariumMenu';

export const AccountSecurityPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const normalizedRole = user?.role?.toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN';
  const isAluno = normalizedRole === 'ALUNO';
  const isFruticultura = user?.uep === 'fruticultura';
  const isOlericultura = user?.uep === 'olericultura';

  const backPath = (() => {
    if (isAdmin) return '/admin';
    if (isFruticultura) return isAluno ? '/fruticultura/aluno/pomar' : '/fruticultura/professor/pomar';
    if (isOlericultura) return isAluno ? '/olericultura/aluno/mapa' : '/olericultura/professor/mapa';
    if (isAluno) return '/onboarding/turma';
    return undefined;
  })();

  const uepSubtitle = isAdmin
    ? 'Administração'
    : isFruticultura
      ? 'UEP Fruticultura'
      : isOlericultura
        ? 'UEP Olericultura'
        : APP_CONFIG.institution;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<MfaSetupResponse | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    authService.getMfaStatus().then(
      (status) => { if (active) setEnabled(status.enabled); },
      (err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Não foi possível carregar a segurança da conta.'); }
    );
    return () => { active = false; };
  }, []);

  const beginSetup = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      setSetup(await authService.startMfaSetup());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar a configuração.');
    } finally {
      setBusy(false);
    }
  };

  const enable = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await authService.enableMfa(code.trim());
      setEnabled(true);
      setRecoveryCodes(result.recoveryCodes);
      setSetup(null);
      setCode('');
      setNotice('A autenticação em duas etapas foi ativada. Salve agora os códigos de recuperação.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível ativar a autenticação em duas etapas.');
    } finally {
      setBusy(false);
    }
  };

  const disable = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await authService.disableMfa(code.trim());
      logout();
      navigate('/login', { replace: true, state: { message: 'Autenticação em duas etapas desativada. Entre novamente.' } });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível desativar a autenticação em duas etapas.');
      setBusy(false);
    }
  };

  const copyRecoveryCodes = async () => {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopied(true);
    } catch {
      setError('Não foi possível copiar. Selecione os códigos e copie manualmente.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f1e7] pb-16 text-slate-800 font-sans">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 pt-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu de navegação do sistema"
            className="group flex h-11 items-center gap-2 rounded-2xl bg-[#27633b] px-4 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition cursor-pointer"
          >
            <Menu className="h-4 w-4 transition group-hover:rotate-6" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>

          <BackButton to={backPath} />
        </div>

        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-900/10 bg-white/90 px-4 py-2 shadow-sm backdrop-blur-md">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-[#27633b] to-[#4ade80] text-white shadow-sm">
            {isFruticultura ? (
              <Apple className="h-4 w-4" />
            ) : isAdmin ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <Sprout className="h-4 w-4" />
            )}
          </div>
          <div className="text-right">
            <span className="block text-sm font-bold text-[#27633b] font-brand leading-tight">
              {APP_CONFIG.name}
            </span>
            <p className="text-[10px] font-semibold text-emerald-900/70 tracking-wide uppercase">
              Segurança &bull; {uepSubtitle}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-8 sm:px-6">
        <section className="rounded-3xl border border-emerald-950/10 bg-white p-6 shadow-xl sm:p-9">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-[#27633b]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#658342]">Segurança da conta</p>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Autenticação em duas etapas</h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Proteja os logins por senha e Google com um código temporário do seu aplicativo autenticador.
              </p>
            </div>
          </div>

          {error && <div role="alert" className="mt-6 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertCircle className="h-5 w-5 shrink-0" /><span>{error}</span></div>}
          {notice && <div role="status" className="mt-6 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 className="h-5 w-5 shrink-0" /><span>{notice}</span></div>}
          {enabled === null && !error && <p className="mt-7 text-sm text-slate-500">Carregando configuração...</p>}

          {enabled === false && !setup && (
            <div className="mt-7 rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900">Adicione um autenticador</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Use um aplicativo compatível com TOTP. Você precisará confirmar o primeiro código antes da ativação.</p>
              <Button type="button" variant="primary" className="mt-5" isLoading={busy} onClick={beginSetup}>Configurar autenticador</Button>
            </div>
          )}

          {enabled === false && setup && (
            <div className="mt-7 space-y-5 rounded-2xl border border-slate-200 p-5">
              <div>
                <h2 className="font-bold text-slate-900">1. Leia o QR code</h2>
                <p className="mt-1 text-sm text-slate-600">Abra seu aplicativo autenticador e escaneie este código.</p>
                <img
                  className="mx-auto mt-4 h-56 w-56 rounded-xl border border-slate-200 bg-white p-2"
                  src={`data:image/svg+xml;base64,${btoa(setup.qrCodeSvg)}`}
                  alt="QR code de configuração do autenticador"
                />
                <p className="mt-3 text-center text-xs text-slate-500">Se não puder escanear, informe esta chave manualmente:</p>
                <code className="mt-2 block break-all rounded-lg bg-slate-100 p-3 text-center font-mono text-sm font-bold tracking-widest text-slate-800">{setup.secret}</code>
              </div>
              <form onSubmit={enable} className="space-y-4 border-t border-slate-200 pt-5">
                <h2 className="font-bold text-slate-900">2. Confirme o autenticador</h2>
                <Input id="enable-mfa-code" label="Código de seis dígitos" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} disabled={busy} />
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" variant="primary" isLoading={busy}>Ativar 2FA</Button>
                  <Button type="button" variant="secondary" onClick={() => { setSetup(null); setCode(''); }}>Cancelar</Button>
                </div>
              </form>
            </div>
          )}

          {enabled === true && !recoveryCodes && (
            <form onSubmit={disable} className="mt-7 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
              <p className="font-bold text-emerald-900">2FA está ativado</p>
              <p className="mt-1 text-sm text-emerald-800">Para desativar, confirme com seu código TOTP ou use um código de recuperação. As sessões atuais serão encerradas.</p>
              <div className="mt-4 space-y-4">
                <Input id="disable-mfa-code" label="Código TOTP ou de recuperação" autoComplete="one-time-code" maxLength={24} value={code} onChange={(event) => setCode(event.target.value)} disabled={busy} />
                <Button type="submit" variant="danger" isLoading={busy}>Desativar 2FA</Button>
              </div>
            </form>
          )}

          {recoveryCodes && (
            <section className="mt-7 rounded-2xl border border-amber-300 bg-amber-50 p-5" aria-labelledby="recovery-heading">
              <h2 id="recovery-heading" className="font-bold text-amber-950">Guarde seus códigos de recuperação</h2>
              <p className="mt-2 text-sm leading-6 text-amber-900">Cada código só pode ser usado uma vez. Eles não serão exibidos novamente.</p>
              <p className="mt-2 text-sm leading-6 text-amber-900">As sessões anteriores foram encerradas; depois de salvar os códigos, você entrará novamente usando o autenticador.</p>
              <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-white p-4 font-mono text-sm font-bold sm:grid-cols-2">
                {recoveryCodes.map((recoveryCode) => <code key={recoveryCode}>{recoveryCode}</code>)}
              </div>
              <Button type="button" variant="secondary" className="mt-4" leftIcon={<Copy className="h-4 w-4" />} onClick={copyRecoveryCodes}>{copied ? 'Códigos copiados' : 'Copiar códigos'}</Button>
              <button
                type="button"
                className="ml-4 text-sm font-semibold text-amber-950 underline"
                onClick={() => {
                  setRecoveryCodes(null);
                  logout();
                  navigate('/login', { replace: true, state: { message: '2FA ativado. Entre usando seu autenticador.' } });
                }}
              >
                Já salvei; sair e entrar
              </button>
            </section>
          )}
        </section>
      </main>

      {isFruticultura ? (
        <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
      ) : (
        <TerrariumMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
      )}
    </div>
  );
};
