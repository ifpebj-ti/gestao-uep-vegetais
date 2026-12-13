import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  X,
  Compass,
  ChevronRight,
  Apple,
  LogOut,
  Settings,
  Wrench,
  Users,
  TreeDeciduous,
  Scale,
  Leaf,
  Droplets,
  ShieldCheck,
} from 'lucide-react';
import { APP_CONFIG } from '../../../config/constants';
import { useAuth } from '../../../contexts/AuthContext';
import { resolveAuthoritativeRole } from '../../auth/utils/roleIdentifier';
import { QuadraPomar } from '../data/pomarData';

export interface PomarMenuProps {
  isOpen: boolean;
  onClose: () => void;
  quadras?: QuadraPomar[];
  onFocusQuadra?: (quadraId: string) => void;
}

export const PomarMenu: React.FC<PomarMenuProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  if (!isOpen) return null;

  const role = resolveAuthoritativeRole(user?.role);
  const isProfessor = role === 'PROFESSOR';
  const isAluno = role === 'ALUNO';
  const perfilLabel = isProfessor ? 'Professor' : isAluno ? 'Aluno' : role === 'ADMIN' ? 'Administrador' : 'Usuário';
  const nomeUsuario = user?.nome || 'Usuário';

  const isPomarActive = location.pathname.endsWith('/pomar');
  const isEquipamentosActive = location.pathname.includes('/equipamentos');
  const isConfiguracoesActive = location.pathname.includes('/configuracoes');

  const handleNavigate = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <div className="fixed inset-0 z-50 flex print:hidden">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity animate-in fade-in"
      />

      <div className="relative flex w-full max-w-sm flex-col bg-white shadow-2xl transition-transform animate-in slide-in-from-left duration-300">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-emerald-900/10 bg-gradient-to-r from-emerald-50/60 to-white p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#27633b] text-white shadow-md">
              <Apple className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#27633b] font-brand leading-tight">{APP_CONFIG.name}</h2>
              <p className="text-[11px] font-semibold text-emerald-800">
                UEP Fruticultura • {APP_CONFIG.institution}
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

        {/* Saudação e perfil */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-700 truncate">
                Bem - vindo, <span className="text-[#27633b] font-bold">{nomeUsuario}</span>
              </p>
              {user?.email && <p className="text-[11px] text-slate-400 truncate mt-0.5">{user.email}</p>}
            </div>
            <span className="rounded-full bg-[#27633b]/10 px-2.5 py-1 text-[11px] font-bold text-[#27633b] shrink-0">
              {perfilLabel}
            </span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1 text-xs">
          <div className="pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3">
            Módulos do Pomar
          </div>

          <button
            onClick={() => handleNavigate(isAluno ? '/fruticultura/aluno/pomar' : '/fruticultura/professor/pomar')}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 transition cursor-pointer ${
              isPomarActive
                ? 'bg-emerald-50 font-bold text-[#27633b]'
                : 'font-semibold text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-3">
              <Compass className={`h-4 w-4 ${isPomarActive ? 'text-[#27633b]' : 'text-emerald-700'}`} />
              <span>{isAluno ? 'Minhas Quadras & Mapa' : 'Mapa do Pomar'}</span>
            </div>
            {isPomarActive ? (
              <span className="h-2 w-2 rounded-full bg-[#27633b]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {isAluno && (
            <>
              <button
                onClick={() => handleNavigate('/fruticultura/aluno/turmas')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Users className="h-4 w-4 text-emerald-700" />
                  <span>Minhas Turmas</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/aluno/areas')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <TreeDeciduous className="h-4 w-4 text-emerald-700" />
                  <span>Minhas Áreas</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/aluno/colheita')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Scale className="h-4 w-4 text-emerald-700" />
                  <span>Colheita</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/aluno/modelos-culturas')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Leaf className="h-4 w-4 text-emerald-600" />
                  <span>Modelos de Culturas</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/aluno/irrigacao')}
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
            </>
          )}

          {isProfessor && (
            <>
              <button
                onClick={() => handleNavigate('/fruticultura/professor/turmas')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Users className="h-4 w-4 text-emerald-700" />
                  <span>Minhas Turmas</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/professor/areas')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <TreeDeciduous className="h-4 w-4 text-emerald-700" />
                  <span>Gestão de Áreas</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/professor/colheita')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Scale className="h-4 w-4 text-emerald-700" />
                  <span>Colheita</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/professor/modelos-culturas')}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Leaf className="h-4 w-4 text-emerald-600" />
                  <span>Modelos de Culturas</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleNavigate('/fruticultura/professor/irrigacao')}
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
                onClick={() => handleNavigate('/fruticultura/professor/equipamentos')}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 transition cursor-pointer ${
                  isEquipamentosActive
                    ? 'bg-emerald-50 font-bold text-[#27633b]'
                    : 'font-semibold text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Wrench className={`h-4 w-4 ${isEquipamentosActive ? 'text-[#27633b]' : 'text-emerald-700'}`} />
                  <span>Materiais & Equipamentos</span>
                </div>
                {isEquipamentosActive ? (
                  <span className="h-2 w-2 rounded-full bg-[#27633b]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                )}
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

          {isProfessor && (
            <button
              onClick={() => handleNavigate('/fruticultura/professor/configuracoes')}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 transition cursor-pointer ${
                isConfiguracoesActive
                  ? 'bg-emerald-50 font-bold text-[#27633b]'
                  : 'font-semibold text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <Settings className="h-4 w-4 text-[#27633b]" />
                <span>Configurações & Layout 3D</span>
              </div>
              {isConfiguracoesActive && <span className="h-2 w-2 rounded-full bg-[#27633b]" />}
            </button>
          )}

          <button
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4 text-red-500" />
            <span>Sair da Conta</span>
          </button>
        </nav>

        <div className="border-t border-slate-100 p-4 text-[11px] text-slate-400 text-center">
          <p className="font-semibold text-slate-600">
            {APP_CONFIG.name} v{APP_CONFIG.version}
          </p>
          <p>{APP_CONFIG.subtitle}</p>
        </div>
      </div>
    </div>
  );
};
