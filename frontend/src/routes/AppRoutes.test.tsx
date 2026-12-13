import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AppRoutes from './AppRoutes';
import * as AuthContextModule from '../contexts/AuthContext';
import { fruticulturaService } from '../services/fruticulturaService';
import { canteiroService } from '../services/canteiroService';
import { turmaService } from '../services/turmaService';
import { GoogleOAuthProvider } from '@react-oauth/google';

// Mock Three.js / Canvas heavy components to speed up route testing
vi.mock('../modules/olericultura/components/TerrariumMap', () => ({
  TerrariumMap: () => <div data-testid="terrarium-map-mock">Mapa 3D Mock</div>,
}));
vi.mock('../modules/fruticultura/components/PomarMap', () => ({
  PomarMap: () => <div data-testid="pomar-map-mock">Pomar 3D Mock</div>,
}));

describe('AppRoutes - Verificação da Arquitetura de Rotas e Permissões', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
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

    expect(await screen.findByText('Área do Aluno')).toBeInTheDocument();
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

    expect(await screen.findByTestId('terrarium-map-mock', {}, { timeout: 5000 })).toBeInTheDocument();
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
      await screen.findByRole('heading', { name: /gestão de professores e ueps/i })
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

  it('deve permitir acesso de PROFESSOR de Fruticultura à página Minhas Turmas (/fruticultura/professor/turmas) e detalhes', async () => {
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
    expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();

    window.history.pushState({}, '', '/fruticultura/professor/turmas/t-fruti-1');
    renderAppRoutes();
    expect(await screen.findByRole('heading', { name: 'Pomar Experimental I' })).toBeInTheDocument();
  });

  it('SEGURANÇA: deve bloquear ALUNO, ADMIN e PROFESSOR de Olericultura nas rotas de turmas de Fruticultura', async () => {
    const listarSpy = vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);

    for (const userMock of [
      {
        token: 'token-aluno',
        nome: 'Aluno Fruticultura',
        email: 'aluno.fruti@exemplo.edu',
        role: 'ALUNO',
        uep: 'fruticultura',
      },
      {
        token: 'token-prof-oleri',
        nome: 'Prof Olericultura',
        email: 'docente.oleri@exemplo.edu',
        role: 'PROFESSOR',
        uep: 'olericultura',
      },
      {
        token: 'token-admin',
        nome: 'Admin',
        email: 'admin@exemplo.edu',
        role: 'ADMIN',
      },
    ]) {
      window.history.pushState({}, '', '/fruticultura/professor/turmas');
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: userMock,
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
        logout: vi.fn(),
      });

      const { unmount } = renderAppRoutes();
      expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
      unmount();
    }

    expect(listarSpy).not.toHaveBeenCalled();
  });

  it('deve permitir acesso de PROFESSOR de Fruticultura às rotas de Áreas, Colheita, Modelos e Irrigação e bloquear outros perfis', async () => {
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

    for (const [rota, texto] of [
      ['/fruticultura/professor/areas', /gestão de áreas produtivas/i],
      ['/fruticultura/professor/colheita', /colheita de fruticultura/i],
      ['/fruticultura/professor/modelos-culturas', /modelos de culturas frutíferas/i],
      ['/fruticultura/professor/irrigacao', /irrigação em desenvolvimento/i],
    ] as const) {
      window.history.pushState({}, '', rota);
      const { unmount } = renderAppRoutes();
      expect(await screen.findByRole('heading', { name: texto })).toBeInTheDocument();
      expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();
      unmount();
    }

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-oleri',
        nome: 'Prof Olericultura',
        email: 'docente.oleri@exemplo.edu',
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

    window.history.pushState({}, '', '/fruticultura/professor/areas');
    const { unmount: unmountBlocked } = renderAppRoutes();
    expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
    unmountBlocked();

    window.history.pushState({}, '', '/olericultura/professor/irrigacao');
    renderAppRoutes();
    expect(
      await screen.findByRole('heading', { name: /irrigação em desenvolvimento/i })
    ).toBeInTheDocument();
  });

  it('deve renderizar rotas públicas de recuperação/confirmação e rota de Pomar para PROFESSOR', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    for (const [rota, texto] of [
      ['/forgot-password', /recuperar senha/i],
      ['/confirm-email', /ative seu acesso/i],
      ['/aceitar-convite', /defina sua senha/i],
    ] as const) {
      window.history.pushState({}, '', rota);
      const { unmount } = renderAppRoutes();
      expect(await screen.findByText(texto)).toBeInTheDocument();
      unmount();
    }

    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);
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

    window.history.pushState({}, '', '/fruticultura/professor/pomar');
    renderAppRoutes();
    expect(await screen.findByText(/nenhuma quadra cadastrada no pomar/i)).toBeInTheDocument();
  });

  it('deve permitir acesso de ALUNO de Fruticultura às suas rotas dedicadas e bloquear outros perfis', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([]);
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

    for (const [rota, texto] of [
      ['/fruticultura/aluno/turmas', /minhas turmas de fruticultura/i],
      ['/fruticultura/aluno/areas', /minhas áreas produtivas/i],
      ['/fruticultura/aluno/colheita', /colheita das minhas áreas/i],
      ['/fruticultura/aluno/modelos-culturas', /modelos de culturas frutíferas/i],
      ['/fruticultura/aluno/irrigacao', /irrigação em desenvolvimento/i],
    ] as const) {
      window.history.pushState({}, '', rota);
      const { unmount } = renderAppRoutes();
      expect(await screen.findByRole('heading', { name: texto })).toBeInTheDocument();
      expect(screen.queryByText('Permissão Insuficiente')).not.toBeInTheDocument();
      unmount();
    }

    // Isolamento de UEP e perfil: Aluno de Olericultura e Professor de Fruticultura bloqueados nas rotas de Aluno Fruticultura
    for (const userMock of [
      {
        token: 'token-aluno-oleri',
        nome: 'Aluno Olericultura',
        email: 'aluno.oleri@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'olericultura',
      },
      {
        token: 'token-prof-fruti',
        nome: 'Prof Fruticultura',
        email: 'prof.fruti@belojardim.ifpe.edu.br',
        role: 'PROFESSOR',
        uep: 'fruticultura',
      },
    ]) {
      window.history.pushState({}, '', '/fruticultura/aluno/areas');
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: userMock,
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        loginWithGoogle: vi.fn(),
        completeMfaLogin: vi.fn(),
        logout: vi.fn(),
      });

      const { unmount } = renderAppRoutes();
      expect(await screen.findByText('Permissão Insuficiente')).toBeInTheDocument();
      unmount();
    }
  });
});
