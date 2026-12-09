import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { authService, UserSession } from './authService';
import { APP_CONFIG } from '../config/constants';

describe('authService', () => {
  const mockSession: UserSession = {
    token: 'jwt-mock-token-xyz',
    nome: 'Maria Silva',
    email: 'maria@ifpe.edu.br',
  };

  const stubPostFetch = (apiResponse: unknown) => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ headerName: 'X-XSRF-TOKEN', token: 'csrf-test-token' }),
      })
      .mockResolvedValueOnce(apiResponse);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('deve salvar a sessão temporária no sessionStorage por padrão', () => {
    authService.saveSession(mockSession);

    const stored = sessionStorage.getItem(APP_CONFIG.storageKeys.session);
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored!)).toEqual(mockSession);
    expect(localStorage.getItem(APP_CONFIG.storageKeys.session)).toBeNull();
  });

  it('deve salvar a sessão no localStorage quando lembrar-me estiver ativo', () => {
    authService.saveSession(mockSession, true);

    expect(localStorage.getItem(APP_CONFIG.storageKeys.session)).not.toBeNull();
    expect(sessionStorage.getItem(APP_CONFIG.storageKeys.session)).toBeNull();
  });

  it('deve retornar a sessão ativa através de getSession', () => {
    authService.saveSession(mockSession);

    const session = authService.getSession();
    expect(session).toEqual(mockSession);
    expect(authService.isAuthenticated()).toBe(true);
  });

  it('deve retornar null para getSession se não houver dados salvos', () => {
    const session = authService.getSession();
    expect(session).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
  });

  it('deve revogar a sessão no servidor via POST /api/auth/logout com CSRF e limpar o storage em finally', async () => {
    authService.saveSession(mockSession);
    expect(authService.isAuthenticated()).toBe(true);

    let tokenPresenteDuranteLogout = false;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/auth/csrf')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ headerName: 'X-XSRF-TOKEN', token: 'csrf-logout-token' }),
        });
      }
      if (url.includes('/auth/logout')) {
        tokenPresenteDuranteLogout = Boolean(sessionStorage.getItem(APP_CONFIG.storageKeys.session));
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ message: 'Sessao encerrada com sucesso' }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    await authService.logout();

    expect(tokenPresenteDuranteLogout).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/logout'),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      })
    );
    const logoutCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/auth/logout'));
    const logoutHeaders = new Headers(logoutCall?.[1]?.headers);
    expect(logoutHeaders.get('Authorization')).toBe(`Bearer ${mockSession.token}`);
    expect(logoutHeaders.get('X-XSRF-TOKEN')).toBe('csrf-logout-token');
    expect(authService.getSession()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
  });

  it('deve concluir o logout local em finally mesmo quando POST /api/auth/logout falhar por rede', async () => {
    authService.saveSession(mockSession);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await authService.logout();

    expect(authService.getSession()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
  });

  it('deve autenticar com sucesso e salvar a sessão no login', async () => {
    const mockResponse = {
      token: 'jwt-123456',
      nome: 'Maria Silva',
      email: 'maria@ifpe.edu.br',
    };

    stubPostFetch({
      ok: true,
      json: async () => mockResponse,
    });

    const response = await authService.login({
      email: 'maria@ifpe.edu.br',
      senha: 'senha-secreta',
    });

    expect(response).toEqual(mockResponse);
    expect(authService.getSession()).toEqual(mockResponse);
  });

  it('deve lançar erro apropriado para credenciais inválidas', async () => {
    stubPostFetch({
      ok: false,
      status: 403,
      json: async () => ({ message: 'Acesso negado' }),
    });

    await expect(
      authService.login({
        email: 'invalido@ifpe.edu.br',
        senha: 'errada',
      })
    ).rejects.toThrow('E-mail ou senha incorretos.');
  });

  it('deve registrar usuário com sucesso', async () => {
    stubPostFetch({
      ok: true,
      status: 201,
    });

    const result = await authService.register({
      nome: 'Isabela',
      email: 'isabela@ifpe.edu.br',
      senha: 'minhasenhasegura',
    });

    expect(result).toEqual({ message: 'Conta criada com sucesso!' });
  });

  it('deve lançar erro caso o e-mail já esteja cadastrado (409)', async () => {
    stubPostFetch({
      ok: false,
      status: 409,
      json: async () => ({ erro: 'E-mail já cadastrado' }),
    });

    await expect(
      authService.register({
        nome: 'Isabela',
        email: 'isabela@ifpe.edu.br',
        senha: 'minhasenhasegura',
      })
    ).rejects.toThrow('Este e-mail já está cadastrado.');
  });

  it('deve confirmar e-mail com token válido', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ message: 'E-mail ativado!' }),
      })
    );

    const result = await authService.confirmEmail('token-123');
    expect(result).toEqual({ message: 'E-mail ativado!' });
  });

  it('deve lançar erro ao confirmar e-mail com token inválido', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ erro: 'Token inválido' }),
      })
    );

    await expect(authService.confirmEmail('token-invalido')).rejects.toThrow(
      'Token inválido'
    );
  });

  it('deve reenviar e-mail de confirmação com sucesso', async () => {
    stubPostFetch({
      ok: true,
      json: async () => ({ message: 'Novo e-mail enviado' }),
    });

    const result = await authService.resendConfirmation('isabela@ifpe.edu.br');
    expect(result).toEqual({ message: 'Novo e-mail enviado' });
  });

  it('deve autenticar com Google e salvar a sessÃ£o', async () => {
    const mockResponse = {
      token: 'jwt-google',
      nome: 'Ana Beatriz',
      email: 'ana@discente.ifpe.edu.br',
      role: 'ALUNO',
    };

    stubPostFetch({
      ok: true,
      json: async () => mockResponse,
    });

    const response = await authService.loginWithGoogle('id-token-google');

    expect(response).toEqual(mockResponse);
    expect(authService.getSession()).toEqual(mockResponse);
    expect(fetch).toHaveBeenCalledWith(
      `${APP_CONFIG.apiBaseUrl}/auth/login/google`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ credential: 'id-token-google' }),
      })
    );
  });

  it('deve informar quando o Google rejeitar conta nao institucional', async () => {
    stubPostFetch({
      ok: false,
      status: 422,
      json: async () => ({ erro: 'Use uma conta Google institucional' }),
    });

    await expect(authService.loginWithGoogle('id-token-pessoal')).rejects.toThrow(
      'Use uma conta Google institucional'
    );
  });

  describe('Auditoria de Segurança — Correções Críticas', () => {
    // Função auxiliar para gerar JWT mock assinado estruturado
    const buildMockJwt = (sub: string, role: string, expOffsetSec = 3600) => {
      const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const payload = btoa(
        JSON.stringify({
          sub,
          role,
          nome: 'Usuario Teste',
          exp: Math.floor(Date.now() / 1000) + expOffsetSec,
        })
      );
      return `${header}.${payload}.assinatura-simulada`;
    };

    it('SEGURANÇA: deve usar exclusivamente o backend para autenticar', async () => {

      const mockBackendResponse = {
        token: buildMockJwt('admin.backend@ifpe.edu.br', 'ADMIN'),
        nome: 'Admin Real',
        email: 'admin.backend@ifpe.edu.br',
        role: 'ADMIN',
      };

      const fetchSpy = stubPostFetch({
        ok: true,
        json: async () => mockBackendResponse,
      });

      const session = await authService.login({
        email: 'admin.backend@ifpe.edu.br',
        senha: 'qualquer-senha',
      });

      expect(fetchSpy).toHaveBeenCalledWith(
        `${APP_CONFIG.apiBaseUrl}/auth/login`,
        expect.any(Object)
      );
      expect(session.role).toBe('ADMIN');
      expect(session.token).toBe(mockBackendResponse.token);
    });

    it('SEGURANÇA: deve impedir escalonamento de privilégios quando usuário altera role no localStorage', () => {
      // Usuário autenticado como ALUNO via JWT legítimo do backend
      const studentJwt = buildMockJwt('aluno.teste@discente.ifpe.edu.br', 'ALUNO');
      const legitimateSession: UserSession = {
        token: studentJwt,
        nome: 'Aluno Teste',
        email: 'aluno.teste@discente.ifpe.edu.br',
        role: 'ALUNO',
      };

      authService.saveSession(legitimateSession);

      // Invasor altera manualmente o localStorage para se passar por ADMIN
      const tamperedSession = {
        token: studentJwt,
        nome: 'Aluno Teste',
        email: 'admin.teste@ifpe.edu.br',
        role: 'ADMIN',
      };
      sessionStorage.setItem(APP_CONFIG.storageKeys.session, JSON.stringify(tamperedSession));

      // Ao recuperar a sessão, a integridade do JWT prevalece sobre a adulteração do storage
      const activeSession = authService.getSession();
      expect(activeSession).not.toBeNull();
      expect(activeSession?.role).toBe('ALUNO');
      expect(activeSession?.email).toBe('aluno.teste@discente.ifpe.edu.br');
    });

    it('SEGURANÇA: deve invalidar sessão se o token JWT estiver expirado', () => {
      // JWT expirado há 10 segundos
      const expiredJwt = buildMockJwt('aluno.teste@discente.ifpe.edu.br', 'ALUNO', -10);
      sessionStorage.setItem(
        APP_CONFIG.storageKeys.session,
        JSON.stringify({
          token: expiredJwt,
          nome: 'Aluno Expirado',
          email: 'aluno.teste@discente.ifpe.edu.br',
          role: 'ALUNO',
        })
      );

      const session = authService.getSession();
      expect(session).toBeNull();
    });

    it('SEGURANÇA: logout deve limpar todo o storage local mesmo quando /auth/logout retornar HTTP 500 ou /auth/csrf falhar', async () => {
      authService.saveSession(mockSession, true);
      localStorage.setItem('terrarium_admin_professores', '[]');
      localStorage.setItem('terrarium_turmas', '[]');
      localStorage.setItem('terrarium_selected_uep', 'fruticultura');
      localStorage.setItem('terrarium_canteiro_layout', '{"canteiros":[]}');
      sessionStorage.setItem('temp_flag', '1');

      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
          if (url.includes('/auth/csrf')) {
            return Promise.resolve({
              ok: true,
              status: 200,
              json: async () => ({ headerName: 'X-XSRF-TOKEN', token: 'csrf-500' }),
            });
          }
          return Promise.resolve({
            ok: false,
            status: 500,
            json: async () => ({ erro: 'Erro interno' }),
          });
        })
      );

      await authService.logout();

      expect(authService.getSession()).toBeNull();
      expect(localStorage.getItem('terrarium_admin_professores')).toBeNull();
      expect(localStorage.getItem('terrarium_turmas')).toBeNull();
      expect(localStorage.getItem('terrarium_selected_uep')).toBeNull();
      expect(sessionStorage.getItem('temp_flag')).toBeNull();
      expect(localStorage.getItem('terrarium_canteiro_layout')).toBe('{"canteiros":[]}');

      authService.saveSession(mockSession);
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) })
      );

      await authService.logout();
      expect(authService.getSession()).toBeNull();
    });

    it('logout sem token ou com storage corrompido não deve chamar /auth/logout e deve limpar chaves residuais', async () => {
      localStorage.setItem(APP_CONFIG.storageKeys.session, '{json-corrompido');
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      await authService.logout();

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(localStorage.getItem(APP_CONFIG.storageKeys.session)).toBeNull();
    });

    it('SEGURANÇA: getSession deve sobrepor uep adulterada em storage pela claim do JWT', () => {
      const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const payload = btoa(
        JSON.stringify({
          sub: 'estudante@example.test',
          role: 'ALUNO',
          uep: 'olericultura',
          nome: 'Estudante',
          exp: Math.floor(Date.now() / 1000) + 3600,
        })
      );
      const jwt = `${header}.${payload}.sig`;
      localStorage.setItem(
        APP_CONFIG.storageKeys.session,
        JSON.stringify({
          token: jwt,
          nome: 'Estudante',
          email: 'estudante@example.test',
          role: 'ADMIN',
          uep: 'fruticultura',
        })
      );

      const session = authService.getSession();
      expect(session?.role).toBe('ALUNO');
      expect(session?.uep).toBe('olericultura');
    });

    it('saveSession deve rejeitar token vazio, JWT malformado/expirado ou JWT sem papel válido', () => {
      expect(() => authService.saveSession({ token: '   ', nome: 'A', email: 'a@test' })).toThrow(
        /sessão inválida/i
      );
      expect(() =>
        authService.saveSession({
          token: 'invalido.jwt.aqui',
          nome: 'A',
          email: 'a@test',
          role: 'ALUNO',
        })
      ).toThrow(/expirado ou malformado/i);

      const noRoleJwt = buildMockJwt('a@test', 'SUPERADMIN');
      expect(() =>
        authService.saveSession({ token: noRoleJwt, nome: 'A', email: 'a@test' })
      ).toThrow(/sessão inválida/i);
    });

    it('login, loginWithGoogle, register, confirmEmail e resendConfirmation devem tratar erros HTTP e de rede', async () => {
      // Rede offline em login e Google
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
      await expect(authService.login({ email: 'a@b.c', senha: '123' })).rejects.toThrow(
        /conectar ao servidor/i
      );
      await expect(authService.loginWithGoogle('cred')).rejects.toThrow(/conectar ao servidor/i);
      await expect(
        authService.register({ nome: 'N', email: 'a@b.c', senha: '123' })
      ).rejects.toThrow(/conectar ao servidor/i);
      await expect(authService.confirmEmail('tok')).rejects.toThrow(/conectar ao servidor/i);
      await expect(authService.resendConfirmation('a@b.c')).rejects.toThrow(/conectar ao servidor/i);

      // EMAIL_NAO_VERIFICADO no login
      stubPostFetch({
        ok: false,
        status: 403,
        json: async () => ({ codigo: 'EMAIL_NAO_VERIFICADO' }),
      });
      await expect(authService.login({ email: 'a@b.c', senha: '123' })).rejects.toThrow(
        /confirme seu e-mail institucional/i
      );

      // Google 401 e 500
      stubPostFetch({ ok: false, status: 401, json: async () => ({}) });
      await expect(authService.loginWithGoogle('cred')).rejects.toThrow(
        /validar sua conta google/i
      );

      stubPostFetch({ ok: false, status: 500, json: async () => ({ erro: 'Falha Google' }) });
      await expect(authService.loginWithGoogle('cred')).rejects.toThrow('Falha Google');

      // Resend confirmation HTTP 503
      stubPostFetch({
        ok: false,
        status: 503,
        json: async () => ({ erro: 'SMTP indisponível' }),
      });
      await expect(authService.resendConfirmation('a@b.c')).rejects.toThrow('SMTP indisponível');
    });

    it('validarSessaoAtiva deve preservar localStorage ao persistir, expurgar respostas inválidas e propagar AbortError', async () => {
      const jwt = buildMockJwt('docente@example.test', 'PROFESSOR');
      authService.saveSession(
        { token: jwt, nome: 'Docente', email: 'docente@example.test', role: 'PROFESSOR' },
        true
      );

      // 200 OK com JSON válido atualizando para olericultura e preservando localStorage
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            nome: 'Docente Oficial',
            email: 'docente@example.test',
            role: 'PROFESSOR',
            uep: 'olericultura',
          }),
        })
      );
      const valid = await authService.validarSessaoAtiva(authService.getSession(), { persist: true });
      expect(valid?.uep).toBe('olericultura');
      expect(localStorage.getItem(APP_CONFIG.storageKeys.session)).not.toBeNull();

      // 200 OK com papel inválido -> fail-closed e expurga
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            nome: 'X',
            email: 'docente@example.test',
            role: 'DESCONHECIDO',
          }),
        })
      );
      expect(
        await authService.validarSessaoAtiva({
          token: jwt,
          nome: 'Docente',
          email: 'docente@example.test',
          role: 'PROFESSOR',
        })
      ).toBeNull();

      // 500 -> clearLocalSession
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      );
      expect(
        await authService.validarSessaoAtiva({
          token: jwt,
          nome: 'Docente',
          email: 'docente@example.test',
          role: 'PROFESSOR',
        })
      ).toBeNull();

      // AbortError deve ser relançado
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(abortErr));
      await expect(
        authService.validarSessaoAtiva({
          token: jwt,
          nome: 'Docente',
          email: 'docente@example.test',
          role: 'PROFESSOR',
        })
      ).rejects.toThrow('Aborted');
    });

    it.each([
      ['e-mail ausente', undefined],
      ['e-mail vazio', ''],
      ['e-mail sem arroba', 'docente.example.test'],
    ])(
      'deve rejeitar perfil com %s retornado pelo backend e limpar a sessão',
      async (_cenario, email) => {
        const jwt = buildMockJwt('docente@example.test', 'PROFESSOR');

        authService.saveSession(
          {
            token: jwt,
            nome: 'Docente',
            email: 'docente@example.test',
            role: 'PROFESSOR',
          },
          true
        );

        expect(localStorage.getItem(APP_CONFIG.storageKeys.session)).not.toBeNull();

        vi.stubGlobal(
          'fetch',
          vi.fn().mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
              nome: 'Docente',
              role: 'PROFESSOR',
              email,
              uep: 'olericultura',
            }),
          })
        );

        const result = await authService.validarSessaoAtiva(
          authService.getSession()
        );

        expect(result).toBeNull();
        expect(localStorage.getItem(APP_CONFIG.storageKeys.session)).toBeNull();
        expect(sessionStorage.getItem(APP_CONFIG.storageKeys.session)).toBeNull();
      }
    );


  });
});