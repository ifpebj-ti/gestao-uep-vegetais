import React, { useId } from 'react';
import { Sprout } from 'lucide-react';
import { APP_CONFIG } from '../../../config/constants';
import { LoginMapBackdrop } from './LoginMapBackdrop';

interface AuthLayoutProps {
    children: React.ReactNode;
    /** 'split' mantém o cartão dividido padrão; 'map' utiliza o mapa 3D real como protagonista */
    variant?: 'split' | 'map';
    /** Oculta o cabeçalho de marca Terrarium dentro do cartão no modo 'map' */
    hideBrandHeader?: boolean;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
    children,
    variant = 'split',
    hideBrandHeader = false,
}) => {
    const waveId = useId();
    const waveDeepGradientId = `${waveId}-wave-deep`;
    const waveMidGradientId = `${waveId}-wave-mid`;

    if (variant === 'map') {
        return (
            <main className="relative flex min-h-screen w-full items-center justify-center overflow-x-hidden bg-[#f4f1e7] px-4 py-8 sm:px-6 sm:py-10">
                {/* Mapa 3D real do Terrarium ocupando toda a tela ao fundo */}
                <div
                    aria-hidden="true"
                    className="fixed inset-0 z-0 overflow-hidden bg-[#f4f1e7]"
                >
                    <LoginMapBackdrop />
                    {/* Véu radial muito suave no centro apenas para destacar o card sem apagar o mapa */}
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(244,241,231,0.22)_0%,rgba(244,241,231,0.04)_52%,rgba(23,75,50,0.08)_100%)]" />
                </div>

                {/* Ondas verdes orgânicas em camadas (canto superior direito + rodapé panorâmico) */}
                <div
                    aria-hidden="true"
                    data-testid="login-organic-waves"
                    className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
                >
                    {/* Detalhe orgânico suave no canto superior direito */}
                    <svg
                        viewBox="0 0 420 120"
                        fill="none"
                        preserveAspectRatio="none"
                        className="absolute -right-4 top-0 h-14 w-56 sm:h-20 sm:w-80 lg:h-24 lg:w-[26rem]"
                    >
                        <path
                            d="M0 0 H420 V74 C355 98 280 96 205 64 C135 34 65 24 0 0 Z"
                            fill="#9bc45d"
                            fillOpacity="0.88"
                        />
                        <path
                            d="M55 0 H420 V56 C355 82 285 78 218 46 C158 18 106 8 55 0 Z"
                            fill="#4f8a3b"
                        />
                        <path
                            d="M150 0 H420 V34 C365 54 300 48 242 22 C210 8 180 3 150 0 Z"
                            fill="#27633b"
                        />
                    </svg>

                    {/* Ondas orgânicas em camadas na base da tela */}
                    <svg
                        viewBox="0 0 1440 240"
                        fill="none"
                        preserveAspectRatio="none"
                        className="absolute inset-x-0 bottom-0 h-24 w-full sm:h-32 lg:h-44"
                    >
                        <defs>
                            <linearGradient id={waveDeepGradientId} x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0%" stopColor="#174b32" />
                                <stop offset="50%" stopColor="#27633b" />
                                <stop offset="100%" stopColor="#174b32" />
                            </linearGradient>
                            <linearGradient id={waveMidGradientId} x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0%" stopColor="#4f8a3b" />
                                <stop offset="50%" stopColor="#658342" />
                                <stop offset="100%" stopColor="#3c7736" />
                            </linearGradient>
                        </defs>

                        {/* Camada posterior verde clara (detalhe de contorno orgânico) */}
                        <path
                            d="M0 78 C165 66 320 132 505 186 C685 238 860 226 1045 178 C1200 138 1330 92 1440 84 V240 H0 Z"
                            fill="#9bc45d"
                            fillOpacity="0.9"
                        />

                        {/* Camada intermediária verde médio */}
                        <path
                            d="M0 104 C175 96 335 156 525 204 C705 248 885 234 1075 186 C1225 148 1345 114 1440 108 V240 H0 Z"
                            fill={`url(#${waveMidGradientId})`}
                        />

                        {/* Camada frontal verde institucional escuro */}
                        <path
                            d="M0 124 C185 116 345 176 545 218 C735 256 925 240 1125 196 C1255 168 1360 138 1440 134 V240 H0 Z"
                            fill={`url(#${waveDeepGradientId})`}
                        />
                    </svg>
                </div>

                {/* Marca institucional IFPE sobre a onda verde inferior esquerda */}
                <aside
                    aria-label="Identificação institucional"
                    className="pointer-events-none fixed bottom-4 left-5 z-[15] hidden items-center gap-3 text-white sm:flex lg:bottom-5 lg:left-7"
                >
                    <div className="flex items-center gap-2">
                        <svg
                            viewBox="0 0 36 44"
                            fill="none"
                            aria-hidden="true"
                            className="h-7 w-6 shrink-0"
                        >
                            <circle cx="5" cy="5" r="4" fill="#d7e6b7" />
                            <rect x="13" y="1" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="25" y="1" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="1" y="12" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="13" y="12" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="1" y="23" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="13" y="23" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="25" y="23" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="1" y="34" width="8" height="8" rx="1.5" fill="white" />
                            <rect x="13" y="34" width="8" height="8" rx="1.5" fill="white" />
                        </svg>
                        <span className="text-base font-extrabold tracking-wide">IFPE</span>
                    </div>
                    <span className="h-7 w-px bg-white/40" aria-hidden="true" />
                    <div className="text-[11px] font-medium leading-tight text-white/95">
                        <p>Campus</p>
                        <p>Belo Jardim</p>
                    </div>
                </aside>

                {/* Card de Autenticação perfeitamente centralizado nos dois eixos */}
                <section className="relative z-20 w-full max-w-[440px] rounded-3xl border border-[#27633b]/15 bg-[#fdfcf8]/95 p-6 shadow-[0_24px_64px_-16px_rgba(23,75,50,0.28)] backdrop-blur-md sm:p-8">
                    {!hideBrandHeader && (
                        /* Identidade da Plataforma Terrarium */
                        <header className="mb-5 flex flex-col items-center text-center">
                            <div className="flex items-center gap-3.5">
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#658342] via-[#27633b] to-[#174b32] text-white shadow-md shadow-[#27633b]/25">
                                    <Sprout className="h-6 w-6" aria-hidden="true" />
                                </div>
                                <div className="text-left">
                                    <h1 className="font-brand text-3xl font-bold leading-none tracking-tight text-[#174b32]">
                                        {APP_CONFIG.name}
                                    </h1>
                                    <p className="mt-1 text-xs font-semibold tracking-wide text-[#26352a]/75">
                                        {APP_CONFIG.subtitle}
                                    </p>
                                </div>
                            </div>
                            <div
                                aria-hidden="true"
                                className="mt-4 h-1 w-10 rounded-full bg-[#658342]"
                            />
                        </header>
                    )}

                    {children}
                </section>
            </main>
        );
    }

    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f5f8f3] px-4 py-10 sm:px-6">
            <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#dce8c8] opacity-70 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -right-28 h-[28rem] w-[28rem] rounded-full bg-[#ead9b8] opacity-60 blur-3xl" />

            <div className="relative grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl shadow-[#34452b]/15 md:min-h-[610px] md:grid-cols-2">
                
                {/* Lado Esquerdo - Branding Verde */}
                <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#174b32] via-[#22633b] to-[#658342] p-8 text-white sm:p-12">
                    <div aria-hidden="true" className="absolute -right-20 top-24 h-64 w-64 rounded-full border border-white/10" />
                    <div aria-hidden="true" className="absolute -right-10 top-34 h-44 w-44 rounded-full border border-white/10" />
                    <div aria-hidden="true" className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[#a7b86b]/20" />

                    <div className="relative">
                        <div className="mb-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                            <Sprout className="h-8 w-8" aria-hidden="true" />
                        </div>
                        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#d7e6b7]">
                            Conhecimento que floresce
                        </p>
                        <h1 className="font-brand max-w-sm text-3xl font-extrabold leading-tight sm:text-4xl">
                            {APP_CONFIG.name}
                        </h1>
                        <p className="mt-4 max-w-sm text-base leading-relaxed text-white/80">
                            {APP_CONFIG.subtitle}
                        </p>
                    </div>
                    
                    <div className="relative mt-12 border-t border-white/20 pt-5">
                        <p className="text-sm font-medium text-white/90">{APP_CONFIG.institution}</p>
                        <p className="mt-1 text-xs text-white/60">Cultivando novas possibilidades.</p>
                    </div>
                </section>

                {/* Lado Direito - Onde o Formulário entra */}
                <section className="flex items-center justify-center px-6 py-10 sm:px-12">
                    <div className="w-full max-w-sm">
                        
                        {children}

                        <p className="mt-8 text-center text-xs text-slate-400">
                            {APP_CONFIG.name} v{APP_CONFIG.version}
                        </p>
                    </div>
                </section>
            </div>
        </main>
    );
};
