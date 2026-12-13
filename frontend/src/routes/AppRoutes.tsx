import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '../contexts/AuthContext';
import { UepProvider } from '../contexts/UepContext';
import { ProtectedRoute } from './ProtectedRoute';
import { LoginPage } from '../modules/auth/pages/LoginPage';
import { TrocaSenhaInicialPage } from '../modules/auth/pages/TrocaSenhaInicialPage';
import { AdminDashboardPage } from '../modules/admin/pages/AdminDashboardPage';
import { AlunoMapaPage } from '../modules/olericultura/pages/aluno/AlunoMapaPage';
import { AlunoCanteiroDetailPage } from '../modules/olericultura/pages/aluno/AlunoCanteiroDetailPage';
import { TurmasProfessorPage } from '../modules/olericultura/pages/professor/TurmasProfessorPage';
import { TurmaDetalheProfessorPage } from '../modules/olericultura/pages/professor/TurmaDetalheProfessorPage';

// Code-splitting via React.lazy para reduzir o bundle inicial
const ForgotPasswordPage = React.lazy(() =>
  import('../modules/auth/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ConfirmEmailPage = React.lazy(() =>
  import('../modules/auth/pages/ConfirmEmailPage').then((m) => ({ default: m.ConfirmEmailPage }))
);
const AcceptInvitationPage = React.lazy(() =>
  import('../modules/auth/pages/AcceptInvitationPage').then((m) => ({ default: m.AcceptInvitationPage }))
);
const AlunoOnboardingPage = React.lazy(() =>
  import('../modules/auth/pages/AlunoOnboardingPage').then((m) => ({ default: m.AlunoOnboardingPage }))
);
const MfaChallengePage = React.lazy(() =>
  import('../modules/auth/pages/MfaChallengePage').then((m) => ({ default: m.MfaChallengePage }))
);
const AccountSecurityPage = React.lazy(() =>
  import('../modules/auth/pages/AccountSecurityPage').then((m) => ({ default: m.AccountSecurityPage }))
);
const MapaPage = React.lazy(() =>
  import('../modules/olericultura/pages/professor/MapaPage').then((m) => ({ default: m.MapaPage }))
);
const CanteiroDetailPage = React.lazy(() =>
  import('../modules/olericultura/pages/professor/CanteiroDetailPage').then((m) => ({ default: m.CanteiroDetailPage }))
);
const GestaoCanteirosPage = React.lazy(() =>
  import('../modules/olericultura/pages/professor/GestaoCanteirosPage').then((m) => ({ default: m.GestaoCanteirosPage }))
);
const ColheitaPage = React.lazy(() =>
  import('../modules/olericultura/pages/professor/ColheitaPage').then((m) => ({ default: m.ColheitaPage }))
);
const PomarPage = React.lazy(() =>
  import('../modules/fruticultura/pages/PomarPage').then((m) => ({ default: m.PomarPage }))
);
const SalaEquipamentosPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/SalaEquipamentosPage').then((m) => ({
    default: m.SalaEquipamentosPage,
  }))
);
const ConfiguracoesPomarLayoutPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/ConfiguracoesPomarLayoutPage').then((m) => ({
    default: m.ConfiguracoesPomarLayoutPage,
  }))
);
const TurmasFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/TurmasFruticulturaPage').then((m) => ({
    default: m.TurmasFruticulturaPage,
  }))
);
const TurmaDetalheFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/TurmaDetalheFruticulturaPage').then((m) => ({
    default: m.TurmaDetalheFruticulturaPage,
  }))
);
const GestaoAreasPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/GestaoAreasPage').then((m) => ({
    default: m.GestaoAreasPage,
  }))
);
const AreaDetalheFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/AreaDetalheFruticulturaPage').then((m) => ({
    default: m.AreaDetalheFruticulturaPage,
  }))
);
const ColheitaFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/ColheitaFruticulturaPage').then((m) => ({
    default: m.ColheitaFruticulturaPage,
  }))
);
const ModelosCulturasFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/ModelosCulturasFruticulturaPage').then((m) => ({
    default: m.ModelosCulturasFruticulturaPage,
  }))
);
const IrrigacaoFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/professor/IrrigacaoFruticulturaPage').then((m) => ({
    default: m.IrrigacaoFruticulturaPage,
  }))
);
const AlunoTurmasFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/aluno/AlunoTurmasFruticulturaPage').then((m) => ({
    default: m.AlunoTurmasFruticulturaPage,
  }))
);
const AlunoTurmaDetalheFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/aluno/AlunoTurmaDetalheFruticulturaPage').then((m) => ({
    default: m.AlunoTurmaDetalheFruticulturaPage,
  }))
);
const AlunoAreasFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/aluno/AlunoAreasFruticulturaPage').then((m) => ({
    default: m.AlunoAreasFruticulturaPage,
  }))
);
const AlunoAreaDetalheFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/aluno/AlunoAreaDetalheFruticulturaPage').then((m) => ({
    default: m.AlunoAreaDetalheFruticulturaPage,
  }))
);
const AlunoColheitaFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/aluno/AlunoColheitaFruticulturaPage').then((m) => ({
    default: m.AlunoColheitaFruticulturaPage,
  }))
);
const AlunoModelosCulturasFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/aluno/AlunoModelosCulturasFruticulturaPage').then((m) => ({
    default: m.AlunoModelosCulturasFruticulturaPage,
  }))
);
const AlunoIrrigacaoFruticulturaPage = React.lazy(() =>
  import('../modules/fruticultura/pages/aluno/AlunoIrrigacaoFruticulturaPage').then((m) => ({
    default: m.AlunoIrrigacaoFruticulturaPage,
  }))
);
const IrrigacaoOlericulturaPage = React.lazy(() =>
  import('../modules/olericultura/pages/IrrigacaoOlericulturaPage').then((m) => ({
    default: m.IrrigacaoOlericulturaPage,
  }))
);
const AlunoTurmasOlericulturaPage = React.lazy(() =>
  import('../modules/olericultura/pages/aluno/AlunoTurmasOlericulturaPage').then((m) => ({
    default: m.AlunoTurmasOlericulturaPage,
  }))
);
const ConfiguracoesLayoutPage = React.lazy(() =>
  import('../modules/olericultura/pages/professor/ConfiguracoesLayoutPage').then((m) => ({ default: m.ConfiguracoesLayoutPage }))
);

const PageLoader: React.FC = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#f5f8f3]">
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
      <p className="text-sm font-semibold text-[#27633b]">Carregando Terrarium...</p>
    </div>
  </div>
);

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <UepProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Autenticação */}
              <Route path="/" element={<Navigate to="/login" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/troca-senha-inicial" element={<TrocaSenhaInicialPage />} />
              </Route>
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/confirm-email" element={<ConfirmEmailPage />} />
              <Route path="/aceitar-convite" element={<AcceptInvitationPage />} />
              <Route path="/mfa-challenge" element={<MfaChallengePage />} />

              <Route element={<ProtectedRoute allowedRoles={['ALUNO']} />}>
                <Route path="/aluno/entrar-turma" element={<AlunoOnboardingPage />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route path="/account/security" element={<AccountSecurityPage />} />
              </Route>

              {/* Rotas Protegidas - Perfil Administrador */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
              </Route>

              {/* Rotas Protegidas - Perfil Professor (Olericultura) */}
              <Route element={<ProtectedRoute allowedRoles={['PROFESSOR']} allowedUep={['olericultura']} />}>
                <Route path="/mapa" element={<MapaPage />} />
                <Route path="/olericultura/professor/mapa" element={<MapaPage />} />
                <Route path="/canteiro/:id" element={<CanteiroDetailPage />} />
                <Route path="/olericultura/professor/canteiro/:id" element={<CanteiroDetailPage />} />
                <Route path="/cronograma" element={<GestaoCanteirosPage />} />
                <Route path="/olericultura/professor/cronograma" element={<GestaoCanteirosPage />} />
                <Route path="/gestao-canteiros" element={<GestaoCanteirosPage />} />
                <Route path="/olericultura/professor/gestao-canteiros" element={<GestaoCanteirosPage />} />
                <Route path="/colheita" element={<ColheitaPage />} />
                <Route path="/olericultura/professor/colheita" element={<ColheitaPage />} />
                <Route path="/irrigacao" element={<IrrigacaoOlericulturaPage />} />
                <Route path="/olericultura/professor/irrigacao" element={<IrrigacaoOlericulturaPage />} />
                <Route path="/turmas" element={<TurmasProfessorPage />} />
                <Route path="/olericultura/professor/turmas" element={<TurmasProfessorPage />} />
                <Route path="/turmas/:id" element={<TurmaDetalheProfessorPage />} />
                <Route path="/olericultura/professor/turmas/:id" element={<TurmaDetalheProfessorPage />} />
                <Route path="/configuracoes" element={<ConfiguracoesLayoutPage />} />
                <Route path="/olericultura/configuracoes" element={<ConfiguracoesLayoutPage />} />
              </Route>

              {/* Rotas Protegidas - Perfil Professor (Fruticultura) */}
              <Route element={<ProtectedRoute allowedRoles={['PROFESSOR']} allowedUep={['fruticultura']} />}>
                <Route path="/fruticultura/professor/pomar" element={<PomarPage />} />
                <Route
                  path="/fruticultura/professor/turmas"
                  element={<TurmasFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/professor/turmas/:id"
                  element={<TurmaDetalheFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/professor/areas"
                  element={<GestaoAreasPage />}
                />
                <Route
                  path="/fruticultura/professor/areas/:id"
                  element={<AreaDetalheFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/professor/colheita"
                  element={<ColheitaFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/professor/modelos-culturas"
                  element={<ModelosCulturasFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/professor/irrigacao"
                  element={<IrrigacaoFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/professor/equipamentos"
                  element={<SalaEquipamentosPage />}
                />
                <Route
                  path="/fruticultura/professor/configuracoes"
                  element={<ConfiguracoesPomarLayoutPage />}
                />
              </Route>

              {/* Rotas Protegidas - Perfil Aluno (Olericultura) */}
              <Route element={<ProtectedRoute allowedRoles={['ALUNO']} allowedUep={['olericultura']} />}>
                <Route path="/olericultura/aluno/mapa" element={<AlunoMapaPage />} />
                <Route path="/olericultura/aluno/turmas" element={<AlunoTurmasOlericulturaPage />} />
                <Route path="/olericultura/aluno/canteiro/:id" element={<AlunoCanteiroDetailPage />} />
                <Route path="/olericultura/aluno/cronograma" element={<GestaoCanteirosPage />} />
                <Route path="/olericultura/aluno/gestao-canteiros" element={<GestaoCanteirosPage />} />
                <Route path="/olericultura/aluno/colheita" element={<ColheitaPage />} />
                <Route path="/olericultura/aluno/irrigacao" element={<IrrigacaoOlericulturaPage />} />
              </Route>

              {/* Rotas Protegidas - Perfil Aluno (Fruticultura) */}
              <Route element={<ProtectedRoute allowedRoles={['ALUNO']} allowedUep={['fruticultura']} />}>
                <Route path="/fruticultura/aluno/pomar" element={<PomarPage />} />
                <Route
                  path="/fruticultura/aluno/turmas"
                  element={<AlunoTurmasFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/aluno/turmas/:id"
                  element={<AlunoTurmaDetalheFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/aluno/areas"
                  element={<AlunoAreasFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/aluno/areas/:id"
                  element={<AlunoAreaDetalheFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/aluno/colheita"
                  element={<AlunoColheitaFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/aluno/modelos-culturas"
                  element={<AlunoModelosCulturasFruticulturaPage />}
                />
                <Route
                  path="/fruticultura/aluno/irrigacao"
                  element={<AlunoIrrigacaoFruticulturaPage />}
                />
              </Route>

              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </Suspense>
        </UepProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
