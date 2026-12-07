import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Mail } from 'lucide-react';
import { Button } from '../../../components/Button';
import { GoogleLoginButton } from '../components/GoogleLoginButton';
import { Input } from '../../../components/Input';
import { useAuth } from '../../../contexts/AuthContext';
import { useUep } from '../../../contexts/UepContext';
import { AuthLayout } from '../components/AuthLayout';
import { identifyRoleByEmail } from '../utils/roleIdentifier';
import { UserSession } from '../../../services/authService';

interface LoginPageProps {
    onLoginSuccess?: (userName: string) => void;
}

interface LocationState {
    from?: { pathname: string };
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
    const { login, loginWithGoogle } = useAuth();
    const { setSelectedUep } = useUep();
    const navigate = useNavigate();
    const location = useLocation();

    const [authStep, setAuthStep] = useState<'welcome' | 'email'>('welcome');
    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const emailStepTriggerRef = useRef<HTMLButtonElement | null>(null);
    const didNavigateStepsRef = useRef(false);

    useEffect(() => {
        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, []);

    useEffect(() => {
        if (!didNavigateStepsRef.current) return;
        if (authStep === 'email') {
            document.getElementById('email')?.focus();
        } else {
            emailStepTriggerRef.current?.focus();
        }
    }, [authStep]);

    const handleOpenEmailStep = () => {
        didNavigateStepsRef.current = true;
        setErrorMessage(null);
        setAuthStep('email');
    };

    const handleBackToWelcome = () => {
        didNavigateStepsRef.current = true;
        setErrorMessage(null);
        setShowPassword(false);
        setAuthStep('welcome');
    };

    const redirectAfterLogin = (user: UserSession) => {
        const role = identifyRoleByEmail(user.email, user.role);

        // O Admin só tem acesso ao painel de administração (/admin) e não ao mapa
        if (role === 'ADMIN') {
            navigate('/admin', { replace: true });
            return;
        }

        const userUep = user.uep === 'fruticultura' ? 'fruticultura' : 'olericultura';
        setSelectedUep(userUep);

        // Define a rota padrão com base no perfil e na UEP
        const rotaPadrao = userUep === 'fruticultura'
            ? (role === 'ALUNO' ? '/fruticultura/aluno/pomar' : '/fruticultura/professor/pomar')
            : (role === 'ALUNO' ? '/olericultura/aluno/mapa' : '/olericultura/professor/mapa');

        const fromPath = (location.state as LocationState | null)?.from?.pathname;

        // Se houver uma rota anterior salva, só redireciona para ela se for permitida para o perfil do usuário
        if (fromPath) {
            const rotaValida = role === 'PROFESSOR'
                ? !fromPath.includes('/aluno/') && !fromPath.includes('/admin')
                : role === 'ALUNO'
                    ? !fromPath.includes('/professor/') && !fromPath.includes('/admin')
                    : false;

            if (rotaValida) {
                navigate(fromPath, { replace: true });
                return;
            }
        }

        navigate(rotaPadrao, { replace: true });
    };

    const handleSubmit = async (event: React.SyntheticEvent) => {
        event.preventDefault();
        setErrorMessage(null);
        setSuccessMessage(null);

        if (!email.trim() || !senha) {
            setErrorMessage('Por favor, preencha todos os campos.');
            return;
        }

        setIsLoading(true);
        try {
            const user = await login({ email: email.trim(), senha });
            onLoginSuccess?.(user.nome);
            setSuccessMessage(`Bem-vindo(a), ${user.nome}! Login realizado com sucesso.`);
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            timeoutRef.current = setTimeout(() => {
                redirectAfterLogin(user);
            }, 300);
        } catch (error: unknown) {
            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : 'Erro ao realizar login. Verifique seus dados.',
            );
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleLogin = async (credential: string) => {
        setErrorMessage(null);
        setSuccessMessage(null);
        setIsLoading(true);
        try {
            const user = await loginWithGoogle(credential);
            onLoginSuccess?.(user.nome);
            setSuccessMessage(`Bem-vindo(a), ${user.nome}! Login realizado com sucesso.`);
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            timeoutRef.current = setTimeout(() => {
                redirectAfterLogin(user);
            }, 300);
        } catch (error: unknown) {
            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : 'Erro ao realizar login com Google.',
            );
        } finally {
            setIsLoading(false);
        }
    };

    const feedbackAlerts = (
        <>
            {errorMessage && (
                <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
                    <p>{errorMessage}</p>
                </div>
            )}
            {successMessage && (
                <div role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    <p>{successMessage}</p>
                </div>
            )}
        </>
    );

    return (
        <AuthLayout variant="map">
            {authStep === 'welcome' ? (
                <div className="animate-in fade-in duration-200">
                    {/* Estado 1 — Boas-vindas */}
                    <div className="mb-6 text-center">
                        <h2 className="text-2xl font-bold tracking-tight text-[#26352a]">
                            Bem-vindo ao Terrarium!
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-slate-500">
                            Acesse com sua conta institucional do IFPE
                        </p>
                    </div>

                    {feedbackAlerts}

                    {/* Primeira opção: Continuar com Google */}
                    <div className="max-w-full overflow-hidden">
                        <GoogleLoginButton
                            onSuccess={handleGoogleLogin}
                            onError={() => setErrorMessage('Não foi possível iniciar o login com Google.')}
                            disabled={isLoading}
                        />
                    </div>

                    {/* Divisor OU */}
                    <div className="my-5 flex items-center gap-4">
                        <div className="h-px flex-1 bg-[#27633b]/15" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            OU
                        </span>
                        <div className="h-px flex-1 bg-[#27633b]/15" />
                    </div>

                    {/* Segunda opção: Entrar com e-mail e senha sob demanda */}
                    <button
                        ref={emailStepTriggerRef}
                        type="button"
                        onClick={handleOpenEmailStep}
                        disabled={isLoading}
                        className="relative flex h-12 w-full items-center justify-center rounded-xl border border-[#27633b]/25 bg-white px-4 text-sm font-semibold text-[#26352a] shadow-xs transition hover:border-[#27633b]/45 hover:bg-[#f4f7f1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#27633b]/30 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <Mail
                            className="absolute left-4 h-4 w-4 text-[#27633b]"
                            aria-hidden="true"
                        />
                        <span>Entrar com e-mail e senha</span>
                    </button>
                </div>
            ) : (
                <div className="animate-in fade-in duration-200">
                    {/* Estado 2 — Login com e-mail e senha */}
                    <div className="mb-4 flex items-center justify-between">
                        <button
                            type="button"
                            onClick={handleBackToWelcome}
                            disabled={isLoading}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[#27633b] transition hover:bg-[#27633b]/10 hover:text-[#174b32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#27633b]/30 disabled:opacity-60"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Voltar</span>
                        </button>
                    </div>

                    <div className="mb-5 text-center">
                        <h2 className="text-xl font-bold tracking-tight text-[#26352a]">
                            Entrar com e-mail e senha
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Utilize sua conta institucional do IFPE para continuar.
                        </p>
                    </div>

                    {feedbackAlerts}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <Input
                            id="email"
                            name="email"
                            type="email"
                            label="E-mail"
                            placeholder="voce@exemplo.com"
                            autoComplete="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            disabled={isLoading}
                        />
                        <Input
                            id="senha"
                            name="senha"
                            type={showPassword ? 'text' : 'password'}
                            label="Senha"
                            placeholder="Digite sua senha"
                            autoComplete="current-password"
                            value={senha}
                            onChange={(event) => setSenha(event.target.value)}
                            disabled={isLoading}
                            rightIcon={
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((visible) => !visible)}
                                    className="px-2 text-slate-400 hover:text-[#27633b]"
                                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                >
                                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                                </button>
                            }
                        />

                        <div className="flex justify-end text-sm">
                            <Link to="/forgot-password" className="font-semibold text-[#27633b] hover:text-[#174b32]">
                                Esqueceu a senha?
                            </Link>
                        </div>

                        <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            fullWidth
                            isLoading={isLoading}
                        >
                            Entrar
                        </Button>
                    </form>
                </div>
            )}
        </AuthLayout>
    );
};
