import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  X,
  Compass,
  Layers,
  ChevronRight,
  Sprout,
  Leaf,
  Settings,
  LogOut,
  Droplets,
  Scale,
  ShieldCheck,
  GraduationCap,
} from 'lucide-react';
import { APP_CONFIG } from '../../../config/constants';
import { useAuth } from '../../../contexts/AuthContext';
import { resolveAuthoritativeRole } from '../../auth/utils/roleIdentifier';
import { PerfilUsuario } from '../data/horticulturaData';
import { PainelTurmasProfessor } from './PainelTurmasProfessor';

export interface TerrariumMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onFocusLocation?: (locationId: 'agua' | 'composteira' | 'recepcao') => void;
  alunoViewMode?: 'meus_canteiros' | 'mapa_geral';
  onSelectAlunoViewMode?: (mode: 'meus_canteiros' | 'mapa_geral') => void;
}

export const TerrariumMenu: React.FC<TerrariumMenuProps> = ({
  isOpen,
  onClose,
  onFocusLocation,
  alunoViewMode,
  onSelectAlunoViewMode,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [painelTurmasAberto, setPainelTurmasAberto] = useState(false);

  if (!isOpen) return null;

  const role = resolveAuthoritativeRole(user?.role);
  const isAdmin = role === 'ADMIN';

  // Deriva o perfil diretamente da sessão validada (ADMIN não atua como perfil pedagógico)
  const perfil: PerfilUsuario = (() => {
    if (role === 'ALUNO') return 'aluno';
    if (role === 'PROFESSOR') return 'professor';
    return 'indefinido';
  })();

  const podeEditarLayoutOlericultura =
    perfil === 'professor' &&
    user?.uep === 'olericultura';

  const nomeUsuario = user?.nome || 'Usuário';
  const mapPath = perfil === 'aluno' ? '/olericultura/aluno/mapa' : '/mapa';
  const isMapActive = location.pathname.includes('mapa') || location.pathname === '/map';

  const handleNavigate = (path: string) => {
    onClose();
    navigate(path);
  };

  const handleFocusItem = (locationId: 'agua' | 'composteira' | 'recepcao') => {
    onClose();
    if (onFocusLocation) {
      onFocusLocation(locationId);
    } else {
      navigate(mapPath);
    }
  };

  return (
    <>
      {painelTurmasAberto && (
        <PainelTurmasProfessor
          isOpen={painelTurmasAberto}
          onClose={() => setPainelTurmasAberto(false)}
        />
      )}

      <div className="fixed inset-0 z-50 flex print:hidden">
        {/* Backdrop */}
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity animate-in fade-in"
        />

        {/* Slide Drawer */}
        <div className="relative flex w-full max-w-sm flex-col bg-white shadow-2xl transition-transform animate-in slide-in-from-left duration-300">
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-emerald-900/10 bg-gradient-to-r from-emerald-50/60 to-white p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#27633b] text-white shadow-md">
                <Sprout className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#27633b] font-brand leading-tight">
                  {APP_CONFIG.name}
                </h2>
                <p className="text-[11px] font-semibold text-emerald-800">
                  {APP_CONFIG.institution}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Fechar menu"
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* User Greeting and Role Badge */}
          <div className="p-4 border-b border-slate-100 bg-slate-50/70">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-700 truncate">
                  Bem - vindo, <span className="text-[#27633b] font-bold">{nomeUsuario}</span>
                </p>
                {user?.email && (
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {user.email}
                  </p>
                )}
              </div>
              <span className="rounded-full bg-[#27633b]/10 px-2.5 py-1 text-[11px] font-bold text-[#27633b] shrink-0">
                {isAdmin
                  ? 'Admin'
                  : perfil === 'professor'
                    ? 'Professor'
                    : perfil === 'aluno'
                      ? 'Aluno'
                      : 'Usuário'}
              </span>
            </div>
          </div>

          {/* Navigation Menu Links */}
          <nav className="flex-1 overflow-y-auto p-4 space-y-1 text-xs">
            {isAdmin && (
              <button
                onClick={() => handleNavigate('/admin')}
                className="mb-2 flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 font-bold text-[#174b32] hover:bg-emerald-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-4 w-4 text-[#27633b]" />
                  <span>Painel do Administrador</span>
                </div>
                <ChevronRight className="h-4 w-4 text-[#27633b]" />
              </button>
            )}

            {/* Acesso exclusivo do Professor: Minhas Turmas e Códigos */}
            {perfil === 'professor' && (
              <button
                onClick={() => handleNavigate('/olericultura/professor/turmas')}
                className="mb-2 flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 font-bold text-[#174b32] hover:bg-emerald-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <GraduationCap className="h-4 w-4 text-[#27633b]" />
                  <span>Minhas Turmas & Códigos</span>
                </div>
                <ChevronRight className="h-4 w-4 text-[#27633b]" />
              </button>
            )}

            <div className="pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3">
              Módulos do Terrarium
            </div>

            {perfil === 'aluno' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onSelectAlunoViewMode) {
                      onSelectAlunoViewMode('mapa_geral');
                    } else {
                      navigate('/olericultura/aluno/mapa');
                    }
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 transition cursor-pointer ${
                    isMapActive && alunoViewMode !== 'meus_canteiros'
                      ? 'bg-emerald-50 font-bold text-[#27633b]'
                      : 'font-semibold text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Compass className="h-4 w-4 text-emerald-700" />
                    <span>Mapa da UEP</span>
                  </div>
                  {isMapActive && alunoViewMode !== 'meus_canteiros' ? (
                    <span className="h-2 w-2 rounded-full bg-[#27633b]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('/olericultura/aluno/turmas')}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 transition cursor-pointer ${
                    location.pathname.includes('/olericultura/aluno/turmas')
                      ? 'bg-emerald-50 font-bold text-[#27633b]'
                      : 'font-semibold text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <GraduationCap className="h-4 w-4 text-emerald-700" />
                    <span>Minhas Turmas</span>
                  </div>
                  {location.pathname.includes('/olericultura/aluno/turmas') ? (
                    <span className="h-2 w-2 rounded-full bg-[#27633b]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onSelectAlunoViewMode) {
                      onSelectAlunoViewMode('meus_canteiros');
                    } else {
                      navigate('/olericultura/aluno/mapa?view=canteiros');
                    }
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 transition cursor-pointer ${
                    isMapActive && alunoViewMode === 'meus_canteiros'
                      ? 'bg-emerald-50 font-bold text-[#27633b]'
                      : 'font-semibold text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Sprout className="h-4 w-4 text-emerald-700" />
                    <span>Meus Canteiros</span>
                  </div>
                  {isMapActive && alunoViewMode === 'meus_canteiros' ? (
                    <span className="h-2 w-2 rounded-full bg-[#27633b]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('/olericultura/aluno/irrigacao')}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 transition cursor-pointer ${
                    location.pathname.includes('/olericultura/aluno/irrigacao')
                      ? 'bg-emerald-50 font-bold text-[#27633b]'
                      : 'font-semibold text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Droplets className="h-4 w-4 text-sky-600/70" />
                    <span>Irrigação &amp; Reservatório</span>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    Em breve
                  </span>
                </button>
              </>
            ) : (
              <>
                {/* Active Route: Mapa */}
                {isMapActive ? (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-3 font-bold text-[#27633b]">
                    <div className="flex items-center gap-3">
                      <Compass className="h-4 w-4" />
                      <span>Mapa</span>
                    </div>
                    <span className="h-2 w-2 rounded-full bg-[#27633b]" />
                  </div>
                ) : (
                  <button
                    onClick={() => handleNavigate(mapPath)}
                    className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Compass className="h-4 w-4 text-emerald-700" />
                      <span>Mapa</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </button>
                )}

                <button
                  onClick={() => handleNavigate('/gestao-canteiros')}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Sprout className="h-4 w-4 text-emerald-700" />
                    <span>Gestão de Canteiros</span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>

                <button
                  onClick={() => handleNavigate('/colheita')}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Scale className="h-4 w-4 text-emerald-700" />
                    <span>Colheita</span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>

                <button
                  onClick={() => alert('Módulo de Modelos de Culturas em desenvolvimento')}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Leaf className="h-4 w-4 text-emerald-600" />
                    <span>Modelos de Culturas</span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>

                <button
                  onClick={() => handleNavigate('/olericultura/professor/irrigacao')}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Droplets className="h-4 w-4 text-sky-600/70" />
                    <span>Irrigação &amp; Reservatório</span>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    Em breve
                  </span>
                </button>

                <button
                  onClick={() => handleFocusItem('composteira')}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Layers className="h-4 w-4 text-amber-700" />
                    <span>Compostagem & Minhocário</span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>
              </>
            )}

            <div className="pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3">
              Sistema
            </div>

            <button
              onClick={() => handleNavigate('/account/security')}
              className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>Segurança da Conta</span>
            </button>

            {podeEditarLayoutOlericultura && (
              <button
                onClick={() => handleNavigate('/olericultura/configuracoes')}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <Settings className="h-4 w-4 text-slate-500" />
                <span>Configurações & Layout 3D</span>
              </button>
            )}

            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-red-500" />
              <span>Sair da Conta</span>
            </button>
          </nav>

          {/* Drawer Footer */}
          <div className="border-t border-slate-100 p-4 text-[11px] text-slate-400 text-center">
            <p className="font-semibold text-slate-600">
              {APP_CONFIG.name} v{APP_CONFIG.version}
            </p>
            <p>{APP_CONFIG.subtitle}</p>
          </div>
        </div>
      </div>
    </>
  );
};
