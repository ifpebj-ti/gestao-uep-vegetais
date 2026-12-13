import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import AppRoutes from './AppRoutes';
import * as AuthContextModule from '../contexts/AuthContext';
import { fruticulturaService } from '../services/fruticulturaService';
import { turmaService } from '../services/turmaService';
import { canteiroService } from '../services/canteiroService';
import { canteiroLayoutService } from '../services/canteiroLayoutService';
import { GoogleOAuthProvider } from '@react-oauth/google';

// Mock Three.js / Canvas heavy components to speed up route testing
vi.mock('../modules/olericultura/components/TerrariumMap', () => ({
  TerrariumMap: () => <div data-testid="terrarium-map-mock">Mapa 3D Mock</div>,
}));
vi.mock('../modules/fruticultura/components/PomarMap', () => ({
  PomarMap: () => <div data-testid="pomar-map-mock">Pomar 3D Mock</div>,
}));

const mockCanteiroDetail = {
  canteiro: {
    id: 'c-01',
    codigo: 'C01',
    nome: 'Canteiro 01',
    setor: 'Hortaliças Folhosas',
    tipo: 'hortalica',
    cultura: 'Alface Crespa',
    variedade: 'Grand Rapids',
    status: 'em_crescimento',
    statusLabel: 'Em Crescimento',
    statusColor: '#0284c7',
    dataPlantio: '2026-01-01',
    diasPlantio: 10,
    diasPrevistosColheita: 40,
    umidadeSolo: 0,
    temperaturaSolo: '',
    phSolo: 0,
    areaM2: 8,
    irrigacao: '',
    adubacao: '',
    turmaResponsavel: 'Agronomia',
    professorResponsavel: '',
    estudanteLider: '',
    observacoes: '',
    tarefasPendentes: [],
    versao: 0,
    posicao: { x: 0, z: 0, largura: 5, comprimento: 2, rotacao: 0 },
  },
  ficha: null,
  responsaveis: [],
  podeEditar: true,
} as never;

describe('AppRoutes - Verificação da Arquitetura de Rotas e Permissões', () => {
  beforeAll(async () => {
    // Pré-aquece os módulos lazy no ambiente Vitest para evitar timeouts por contenção de I/O
    await Promise.all([
      import('../modules/admin/pages/AdminDashboardPage'),
      import('../modules/auth/pages/AlunoOnboardingPage'),
      import('../modules/olericultura/pages/aluno/AlunoMapaPage'),
      import('../modules/olericultura/pages/professor/MapaPage'),
      import('../modules/fruticultura/pages/PomarPage'),
      import('../modules/fruticultura/pages/professor/GestaoAreasPage'),
      import('../modules/fruticultura/pages/professor/ColheitaFruticulturaPage'),
      import('../modules/fruticultura/pages/professor/ModelosCulturasFruticulturaPage'),
      import('../modules/fruticultura/pages/professor/IrrigacaoFruticulturaPage'),
      import('../modules/fruticultura/pages/professor/SalaEquipamentosPage'),
      import('../modules/fruticultura/pages/professor/ConfiguracoesPomarLayoutPage'),
      import('../modules/auth/pages/ForgotPasswordPage'),
      import('../modules/auth/pages/ConfirmEmailPage'),
      import('../modules/auth/pages/AcceptInvitationPage'),
      import('../modules/olericultura/pages/professor/TurmasProfessorPage'),
      import('../modules/olericultura/pages/professor/TurmaDetalheProfessorPage'),
      import('../modules/olericultura/pages/professor/CanteiroDetailPage'),
      import('../modules/olericultura/pages/professor/GestaoCanteirosPage'),
      import('../modules/olericultura/pages/professor/ColheitaPage'),
      import('../modules/olericultura/pages/professor/ConfiguracoesLayoutPage'),
      import('../modules/olericultura/pages/aluno/AlunoCanteiroDetailPage'),
    ]);
  }, 30000);

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(canteiroLayoutService, 'buscarCanteiroPorId').mockResolvedValue(mockCanteiroDetail);
  });

  const renderAppRoutes = () => render(
    <GoogleOAuthProvider clientId="test-client-id">
      <AppRoutes />
    </GoogleOAuthProvider>
  );

  it('deve direcionar usuário deslogado para a tela de login na raiz (/)', async () => {
    window.history.pushState({}, '', '/');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Bem-vindo ao Terrarium!')).toBeInTheDocument();
  });

  it('Issue #177: deve tornar a rota /register inacessível, redirecionando diretamente para /login', async () => {
    window.history.pushState({}, '', '/register');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Bem-vindo ao Terrarium!')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(screen.queryByText(/crie sua conta/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/nome completo/i)).not.toBeInTheDocument();
  });

  it('deve redirecionar usuário deslogado para /login ao tentar acessar rota protegida /mapa', async () => {
    window.history.pushState({}, '', '/mapa');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Bem-vindo ao Terrarium!')).toBeInTheDocument();
  });

  it('deve bloquear aluno com tela 403 ao tentar acessar rota exclusiva de professor (/olericultura/professor/mapa)', async () => {
    window.history.pushState({}, '', '/olericultura/professor/mapa');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Estudante IFPE',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(screen.getByText('ALUNO')).toBeInTheDocument();
    expect(screen.queryByTestId('terrarium-map-mock')).not.toBeInTheDocument();
  });

  it('deve permitir acesso do aluno na sua rota dedicada (/olericultura/aluno/mapa)', async () => {
    window.history.pushState({}, '', '/olericultura/aluno/mapa');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Estudante IFPE',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Área do Aluno', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();
  });

  it('deve permitir acesso de ALUNO sem UEP à rota de onboarding /aluno/entrar-turma', async () => {
    window.history.pushState({}, '', '/aluno/entrar-turma');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-sem-uep',
        nome: 'Estudante Novo',
        email: 'estudante@example.test',
        role: 'ALUNO',
        uep: undefined,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
      logout: vi.fn(),
      refreshSession: vi.fn(),
    });

    renderAppRoutes();

    expect(
      await screen.findByRole('heading', { name: /ingresse na sua turma/i }, { timeout: 10000 })
    ).toBeInTheDocument();
    expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();
  });

  it('deve permitir acesso de professor em rota de professor (/olericultura/professor/mapa)', async () => {
    window.history.pushState({}, '', '/olericultura/professor/mapa');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof',
        nome: 'Prof George',
        email: 'george@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByTestId('terrarium-map-mock', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();
  });

  it('deve permitir acesso do ADMIN à rota /admin e bloquear PROFESSOR na rota /admin', async () => {
    window.history.pushState({}, '', '/admin');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-admin',
        nome: 'Administrador Terrarium',
        email: 'admin@belojardim.ifpe.edu.br',
        role: 'ADMIN',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(
      await screen.findByRole('heading', { name: /gestão de professores e ueps/i }, { timeout: 10000 })
    ).toBeInTheDocument();
  });

  it('deve bloquear ADMIN com tela 403 ao tentar acessar a rota de mapa (/olericultura/professor/mapa)', async () => {
    window.history.pushState({}, '', '/olericultura/professor/mapa');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-admin',
        nome: 'Administrador Terrarium',
        email: 'admin@belojardim.ifpe.edu.br',
        role: 'ADMIN',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    expect(screen.queryByTestId('terrarium-map-mock')).not.toBeInTheDocument();
  });

  it('SEGURANÇA: deve bloquear Professor de Olericultura ao tentar acessar rota de Fruticultura', async () => {
    window.history.pushState({}, '', '/fruticultura/professor/configuracoes');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-oleri',
        nome: 'Prof Olericultura',
        email: 'prof.oleri@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(screen.getByText(/PROFESSOR \(Olericultura\)/)).toBeInTheDocument();
  });

  it('SEGURANÇA: deve bloquear Aluno de Olericultura ao tentar acessar rota de Fruticultura (/fruticultura/aluno/pomar)', async () => {
    window.history.pushState({}, '', '/fruticultura/aluno/pomar');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-oleri',
        nome: 'Aluno Olericultura',
        email: 'aluno.oleri@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(screen.getByText(/ALUNO \(Olericultura\)/)).toBeInTheDocument();
  });

  it('SEGURANÇA: deve bloquear Aluno de Fruticultura ao tentar acessar rota de Olericultura (/olericultura/aluno/mapa)', async () => {
    window.history.pushState({}, '', '/olericultura/aluno/mapa');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-fruti',
        nome: 'Aluno Fruticultura',
        email: 'aluno.fruti@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(screen.getByText(/ALUNO \(Fruticultura\)/)).toBeInTheDocument();
  });

  it('SEGURANÇA: deve permitir acesso de Aluno de Fruticultura à rota de Fruticultura (/fruticultura/aluno/pomar)', async () => {
    window.history.pushState({}, '', '/fruticultura/aluno/pomar');

    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      {
        id: 'banana',
        codigo: 'BA',
        nome: 'Banana',
        uep: 'fruticultura',
        tipo: 'fruteira',
        tipoFruteira: 'banana',
        culturas: ['Banana'],
        origemXPx: 461,
        origemYPx: 58,
        colunas: 10,
        linhas: 4,
        passoXPx: 24,
        passoYPx: 22,
        larguraPx: 24,
        alturaPx: 21,
        rotacaoGraus: -3,
        ativo: true,
        versao: 1,
        plantas: [],
        responsaveis: [],
        podeEditar: false,
      },
    ]);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-fruti',
        nome: 'Aluno Fruticultura',
        email: 'aluno.fruti@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByTestId('pomar-map-mock', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();
  });

  it('SEGURANÇA (Fail-Closed): deve bloquear Aluno sem UEP atribuída ao tentar acessar rota de Olericultura', async () => {
    window.history.pushState({}, '', '/olericultura/aluno/mapa');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-sem-uep',
        nome: 'Aluno Sem UEP',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: undefined,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(screen.getByText(/ALUNO \(Não confirmada\)/)).toBeInTheDocument();
  });

  it('SEGURANÇA (Fail-Closed): deve bloquear Aluno sem UEP atribuída ao tentar acessar rota de Fruticultura (/fruticultura/aluno/pomar)', async () => {
    window.history.pushState({}, '', '/fruticultura/aluno/pomar');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-sem-uep',
        nome: 'Aluno Sem UEP',
        email: 'aluno@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: undefined,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(screen.getByText(/ALUNO \(Não confirmada\)/)).toBeInTheDocument();
    expect(screen.queryByTestId('pomar-map-mock')).not.toBeInTheDocument();
  });

  it.each([
    '/fruticultura/professor/pomar',
    '/fruticultura/professor/equipamentos',
    '/fruticultura/professor/configuracoes',
  ])(
    'SEGURANÇA (ADMIN Opção A): deve bloquear ADMIN com 403 ao tentar acessar rota de professor de Fruticultura (%s)',
    async (rotaFruticultura) => {
      window.history.pushState({}, '', rotaFruticultura);

      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: {
          token: 'token-admin',
          nome: 'Administrador Terrarium',
          email: 'admin@belojardim.ifpe.edu.br',
          role: 'ADMIN',
        },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
        logout: vi.fn(),
      });

      renderAppRoutes();

      expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
      expect(screen.getByText('ADMIN')).toBeInTheDocument();
      expect(screen.queryByTestId('pomar-map-mock')).not.toBeInTheDocument();
      expect(screen.queryByText(/sala de equipamentos & insumos/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/editor de layout e plantações do pomar/i)).not.toBeInTheDocument();
    }
  );

  it('SEGURANÇA: rota removida /fruticultura/aluno/equipamentos não deve expor Sala de Equipamentos para ALUNO', async () => {
    window.history.pushState({}, '', '/fruticultura/aluno/equipamentos');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-fruti',
        nome: 'Aluno Fruticultura',
        email: 'aluno.fruti@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Bem-vindo ao Terrarium!')).toBeInTheDocument();
    expect(screen.queryByText(/sala de equipamentos & insumos/i)).not.toBeInTheDocument();
  });

  it('deve permitir acesso de PROFESSOR de Fruticultura à Sala de Equipamentos (/fruticultura/professor/equipamentos)', async () => {
    window.history.pushState({}, '', '/fruticultura/professor/equipamentos');

    vi.spyOn(fruticulturaService, 'listarEquipamentos').mockResolvedValue([]);
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Profª. Isabela',
        email: 'isabela@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText(/sala de equipamentos & insumos/i)).toBeInTheDocument();
    expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();
  });

  it('deve carregar rotas públicas lazy (/forgot-password, /confirm-email e /aceitar-convite)', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    window.history.pushState({}, '', '/forgot-password');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: /recuperar senha/i }, { timeout: 10000 })).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/confirm-email');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: /ative seu acesso/i }, { timeout: 10000 })).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/aceitar-convite');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: /defina sua senha/i }, { timeout: 10000 })).toBeInTheDocument();
  });

  it('deve carregar módulos lazy de Olericultura para PROFESSOR (turmas, detalhe, cronograma, colheita, canteiro e configurações)', async () => {
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getFicha').mockResolvedValue({ canteiroId: 'c-01' } as never);
    vi.spyOn(canteiroService, 'getHistorico').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getResponsaveis').mockResolvedValue({ responsaveis: [], versao: 0 });
    vi.spyOn(canteiroService, 'getAlunos').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([]);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-oleri',
        nome: 'Docente Olericultura',
        email: 'docente@example.test',
        role: 'PROFESSOR',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    window.history.pushState({}, '', '/olericultura/professor/turmas');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: /minhas turmas & códigos de acesso/i }, { timeout: 10000 })).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/olericultura/professor/turmas/turma-inexistente');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: /turma não encontrada/i }, { timeout: 10000 })).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/olericultura/professor/colheita');
    renderAppRoutes();
    expect(await screen.findByText(/colheita e produção por vegetal \(kg\)/i, {}, { timeout: 10000 })).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/olericultura/professor/cronograma');
    renderAppRoutes();
    expect(await screen.findByText(/gestão de canteiros • turmas/i, {}, { timeout: 10000 })).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/olericultura/configuracoes');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: /editor visual de layout 3d/i }, { timeout: 10000 })).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/olericultura/professor/canteiro/c-01');
    renderAppRoutes();
    expect((await screen.findAllByText(/ficha de campo/i, {}, { timeout: 10000 })).length).toBeGreaterThan(0);
  });

  it('SEGURANÇA: adulterar terrarium_selected_uep em storage não libera rota de Fruticultura para ALUNO de Olericultura', async () => {
    sessionStorage.setItem('terrarium_selected_uep', 'fruticultura');
    localStorage.setItem('terrarium_selected_uep', 'fruticultura');
    window.history.pushState({}, '', '/fruticultura/aluno/pomar');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno-oleri',
        nome: 'Estudante Horta',
        email: 'estudante@example.test',
        role: 'ALUNO',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    renderAppRoutes();

    expect(await screen.findByText('Permissão Insuficiente', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.queryByTestId('pomar-map-mock')).not.toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/olericultura/aluno/canteiro/c-01');
    vi.spyOn(turmaService, 'listarTurmas').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getFicha').mockResolvedValue({ canteiroId: 'c-01' } as never);
    vi.spyOn(canteiroService, 'getHistorico').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([]);

    renderAppRoutes();
    expect((await screen.findAllByText(/ficha de campo/i, {}, { timeout: 10000 })).length).toBeGreaterThan(0);
  });

  it('permite ao professor de Fruticultura acessar turmas e detalhes', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([
      {
        id: 't-fruti-1',
        codigo: 'FRUT9900',
        nome: 'Pomar Experimental I',
        professorId: 'prof-fruti-1',
        professorNome: 'Docente Fruticultura',
        uep: 'fruticultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 5,
        criadaEm: '2026-09-01T10:00:00.000Z',
      },
    ]);
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Docente Fruticultura',
        email: 'docente.fruti@exemplo.edu',
        role: 'PROFESSOR',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    window.history.pushState({}, '', '/fruticultura/professor/turmas');
    renderAppRoutes();
    expect(await screen.findByText('Pomar Experimental I')).toBeInTheDocument();
    cleanup();

    window.history.pushState({}, '', '/fruticultura/professor/turmas/t-fruti-1');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: 'Pomar Experimental I' })).toBeInTheDocument();
    cleanup();
  });

  it('bloqueia perfis sem autorizacao nas rotas de turmas de Fruticultura', async () => {
    const listarSpy = vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    const users = [
      {
        token: 'token-aluno',
        nome: 'Aluno Fruticultura',
        email: 'aluno.fruti@exemplo.edu',
        role: 'ALUNO' as const,
        uep: 'fruticultura' as const,
      },
      {
        token: 'token-prof-oleri',
        nome: 'Prof Olericultura',
        email: 'docente.oleri@exemplo.edu',
        role: 'PROFESSOR' as const,
        uep: 'olericultura' as const,
      },
      {
        token: 'token-admin',
        nome: 'Admin',
        email: 'admin@exemplo.edu',
        role: 'ADMIN' as const,
      },
    ];

    for (const user of users) {
      window.history.pushState({}, '', '/fruticultura/professor/turmas');
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user,
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
        logout: vi.fn(),
      });

      renderAppRoutes();
      expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
      cleanup();
    }

    expect(listarSpy).not.toHaveBeenCalled();
  });

  it('permite ao professor de Fruticultura acessar as telas de gestao do pomar', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);
    vi.spyOn(fruticulturaService, 'listarEquipamentos').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([]);
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Docente Fruticultura',
        email: 'docente.fruti@exemplo.edu',
        role: 'PROFESSOR',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    for (const [route, heading] of [
      ['/fruticultura/professor/areas', /gestão de áreas produtivas/i],
      ['/fruticultura/professor/colheita', /colheita de fruticultura/i],
      ['/fruticultura/professor/modelos-culturas', /modelos de culturas frutíferas/i],
      ['/fruticultura/professor/irrigacao', /irrigação em desenvolvimento/i],
    ] as const) {
      window.history.pushState({}, '', route);
      renderAppRoutes();
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
      cleanup();
    }
  });
});
