import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ConfiguracoesPomarLayoutPage } from './ConfiguracoesPomarLayoutPage';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';
import { authService } from '../../../../services/authService';

vi.mock('../../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'prof-f',
      nome: 'Prof Fruticultura',
      email: 'prof.frut@ifpe.edu.br',
      role: 'PROFESSOR',
      uep: 'FRUTICULTURA',
    },
    logout: vi.fn(),
  }),
}));

vi.mock('../../../../services/fruticulturaService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../services/fruticulturaService')>();
  return {
    ...actual,
    fruticulturaService: {
      ...actual.fruticulturaService,
      listarQuadras: vi.fn(),
      obterTerreno: vi.fn(),
      criarQuadra: vi.fn(),
      atualizarQuadra: vi.fn(),
      desativarQuadra: vi.fn(),
      atualizarTerreno: vi.fn(),
    },
  };
});

const quadra1 = {
  id: 'q-1',
  codigo: 'Q1',
  nome: 'Quadra Banana',
  uep: 'fruticultura',
  tipo: 'fruteira',
  culturas: ['Banana'],
  tipoFruteira: 'banana' as const,
  origemXPx: 20,
  origemYPx: 20,
  colunas: 5,
  linhas: 4,
  passoXPx: 25,
  passoYPx: 25,
  larguraPx: 120,
  alturaPx: 100,
  rotacaoGraus: 0,
  ativo: true,
  versao: 1,
  plantas: [],
  responsaveis: [],
  podeEditar: true,
};

const quadra2 = {
  ...quadra1,
  id: 'q-2',
  codigo: 'Q2',
  nome: 'Quadra Citros',
  culturas: ['Laranja', 'Limão'],
  tipoFruteira: 'citros' as const,
  origemXPx: 160,
  origemYPx: 40,
};

const terrenoPomar = {
  uep: 'fruticultura',
  nomeArea: 'UEP Fruticultura',
  origemX: 0,
  origemZ: 0,
  largura: 160,
  comprimento: 135,
  espacamentoGrade: 1,
  tipoFormato: 'RETANGULAR',
  areaTotalM2: 21600,
  versao: 1,
};

describe('ConfiguracoesPomarLayoutPage — validações, searchParams, busca e erros', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fruticulturaService.listarQuadras).mockResolvedValue([quadra1, quadra2] as never);
    vi.mocked(fruticulturaService.obterTerreno).mockResolvedValue(terrenoPomar as never);
  });

  it('abre modal de edição via searchParams (?quadra=q-1&editar=true) e valida todas as regras do formulário', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/fruticultura/layout?quadra=q-1&editar=true']}>
        <ConfiguracoesPomarLayoutPage />
      </MemoryRouter>,
    );

    const codigoInput = (await screen.findByDisplayValue('Q1')) as HTMLInputElement;
    const nomeInput = screen.getByDisplayValue('Quadra Banana') as HTMLInputElement;
    const culturasInput = screen
      .getAllByDisplayValue('Banana')
      .find((el) => el.tagName === 'INPUT') as HTMLInputElement;
    const colunasInput = screen.getByDisplayValue('5') as HTMLInputElement;
    const linhasInput = screen.getByDisplayValue('4') as HTMLInputElement;
    const passoInputs = screen.getAllByDisplayValue('25') as HTMLInputElement[];
    const passoXInput = passoInputs[0];
    const passoYInput = passoInputs[1];
    const rotacaoInput = screen.getByDisplayValue('0') as HTMLInputElement;
    const form = codigoInput.closest('form') as HTMLFormElement;

    // 1. Código vazio
    fireEvent.change(codigoInput, { target: { value: '' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Código e Nome são obrigatórios/i)).toBeInTheDocument();

    // 2. Código > 32
    fireEvent.change(codigoInput, { target: { value: 'A'.repeat(33) } });
    fireEvent.submit(form);
    expect(await screen.findByText(/no máximo 32 caracteres/i)).toBeInTheDocument();

    // 3. Nome > 120
    fireEvent.change(codigoInput, { target: { value: 'Q1' } });
    fireEvent.change(nomeInput, { target: { value: 'N'.repeat(121) } });
    fireEvent.submit(form);
    expect(await screen.findByText(/no máximo 120 caracteres/i)).toBeInTheDocument();

    // 4. Culturas vazio
    fireEvent.change(nomeInput, { target: { value: 'Quadra Banana' } });
    fireEvent.change(culturasInput, { target: { value: ' , ' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Informe ao menos uma cultura plantada/i)).toBeInTheDocument();

    // 5. Colunas inválido
    fireEvent.change(culturasInput, { target: { value: 'Banana' } });
    fireEvent.change(colunasInput, { target: { value: '0' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Colunas deve ser um número inteiro/i)).toBeInTheDocument();

    // 6. Linhas inválido
    fireEvent.change(colunasInput, { target: { value: '5' } });
    fireEvent.change(linhasInput, { target: { value: '0' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Linhas deve ser um número inteiro/i)).toBeInTheDocument();

    // 7. Colunas = 1 e Passo X negativo
    fireEvent.change(colunasInput, { target: { value: '1' } });
    fireEvent.change(linhasInput, { target: { value: '4' } });
    fireEvent.change(passoXInput, { target: { value: '-5' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Passo X não pode ser negativo/i)).toBeInTheDocument();

    // 8. Linhas = 1 e Passo Y negativo
    fireEvent.change(colunasInput, { target: { value: '5' } });
    fireEvent.change(passoXInput, { target: { value: '25' } });
    fireEvent.change(linhasInput, { target: { value: '1' } });
    fireEvent.change(passoYInput, { target: { value: '-2' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Passo Y não pode ser negativo/i)).toBeInTheDocument();

    // 9. Linhas > 1 e Passo Y <= 0
    fireEvent.change(linhasInput, { target: { value: '4' } });
    fireEvent.change(passoYInput, { target: { value: '0' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Passo Y deve ser maior que zero/i)).toBeInTheDocument();

    // 10. Rotação fora de -360..360
    fireEvent.change(passoYInput, { target: { value: '25' } });
    fireEvent.change(rotacaoInput, { target: { value: '500' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/rotação deve estar entre -360 e 360/i)).toBeInTheDocument();

    // 11. Código duplicado (Q2)
    fireEvent.change(rotacaoInput, { target: { value: '0' } });
    fireEvent.change(codigoInput, { target: { value: 'Q2' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Já existe uma quadra ativa com o código informado/i)).toBeInTheDocument();

    // 12. Salva edição válida no rascunho e dispara beforeunload
    fireEvent.change(codigoInput, { target: { value: 'Q1A' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.queryByText(/Já existe uma quadra ativa/i)).not.toBeInTheDocument();
    });

    const evt = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(evt);
    expect(evt.defaultPrevented).toBe(true);

    // Testa filtro de busca no modo tabela
    const tabelaBtn = screen.queryAllByRole('button', { name: /Lista Detalhada/i })[0];
    if (tabelaBtn) {
      fireEvent.click(tabelaBtn);
      const searchInput = container.querySelector('input[type="search"], input[placeholder*="Buscar"]') as HTMLInputElement | null;
      if (searchInput) {
        fireEvent.change(searchInput, { target: { value: 'citros' } });
        expect(screen.getByText('Quadra Citros')).toBeInTheDocument();
      }
    }
  });

  it('usa terreno padrão quando obterTerreno falha com erro não-403', async () => {
    vi.mocked(fruticulturaService.obterTerreno).mockRejectedValueOnce(new Error('Timeout terreno'));

    render(
      <MemoryRouter>
        <ConfiguracoesPomarLayoutPage />
      </MemoryRouter>,
    );

    expect((await screen.findAllByText(/Quadra Banana/i)).length).toBeGreaterThan(0);
  });

  it('exibe erro de permissão quando obterTerreno retorna 403', async () => {
    vi.mocked(fruticulturaService.obterTerreno).mockRejectedValueOnce(
      new ApiError('Acesso negado pomar', 403),
    );

    render(
      <MemoryRouter>
        <ConfiguracoesPomarLayoutPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Acesso negado pomar/i)).toBeInTheDocument();
  });

  it('exibe erro genérico quando listarQuadras falha', async () => {
    vi.mocked(fruticulturaService.listarQuadras).mockRejectedValueOnce(new Error('Servidor indisponível'));

    render(
      <MemoryRouter>
        <ConfiguracoesPomarLayoutPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Servidor indisponível/i)).toBeInTheDocument();
  });
});

describe('authService — ramificações extras de register, confirmEmail, resendConfirmation e saveSession', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('trata erros de rede, 429 e 400 em register, confirmEmail e resendConfirmation', async () => {
    const csrfOk = () =>
      new Response(JSON.stringify({ headerName: 'X-XSRF-TOKEN', token: 'csrf-tok' }), { status: 200 });

    const mockFetchWithCsrf = (handler: () => Promise<Response>) => {
      vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/auth/csrf')) return Promise.resolve(csrfOk());
        return handler();
      });
    };

    // 1. register network error
    mockFetchWithCsrf(() => Promise.reject(new TypeError('Failed to fetch')));
    await expect(
      authService.register({ nome: 'A', email: 'a@b.com', senha: '123', codigoTurma: 'T1' } as never),
    ).rejects.toThrow(/Não foi possível conectar ao servidor/i);

    // 2. register 429
    mockFetchWithCsrf(() => Promise.resolve(new Response(JSON.stringify({}), { status: 429 })));
    await expect(
      authService.register({ nome: 'A', email: 'a@b.com', senha: '123', codigoTurma: 'T1' } as never),
    ).rejects.toThrow(/Muitas tentativas/i);

    // 3. register 400 com erro
    mockFetchWithCsrf(() =>
      Promise.resolve(new Response(JSON.stringify({ erro: 'Dados inválidos' }), { status: 400 })),
    );
    await expect(
      authService.register({ nome: 'A', email: 'a@b.com', senha: '123', codigoTurma: 'T1' } as never),
    ).rejects.toThrow(/Dados inválidos/i);

    // 4. confirmEmail network error e 429
    mockFetchWithCsrf(() => Promise.reject(new TypeError('net')));
    await expect(authService.confirmEmail('tok')).rejects.toThrow(/Não foi possível conectar/i);

    mockFetchWithCsrf(() => Promise.resolve(new Response(JSON.stringify({}), { status: 429 })));
    await expect(authService.confirmEmail('tok')).rejects.toThrow(/Muitas tentativas/i);

    // 5. resendConfirmation network error, 429 e 400
    mockFetchWithCsrf(() => Promise.reject(new TypeError('net')));
    await expect(authService.resendConfirmation('a@b.com')).rejects.toThrow(/Não foi possível conectar/i);

    mockFetchWithCsrf(() => Promise.resolve(new Response(JSON.stringify({}), { status: 429 })));
    await expect(authService.resendConfirmation('a@b.com')).rejects.toThrow(/Muitas tentativas/i);

    mockFetchWithCsrf(() =>
      Promise.resolve(new Response(JSON.stringify({ erro: 'Conta já confirmada' }), { status: 400 })),
    );
    await expect(authService.resendConfirmation('a@b.com')).rejects.toThrow(/Conta já confirmada/i);
  });

  it('valida saveSession com isCurrent falso, requestId obsoleto, token vazio e JWT expirado', () => {
    const validSession = {
      token: 'cookie-session',
      email: 'user@ifpe.edu.br',
      nome: 'User',
      role: 'ALUNO',
      uep: 'OLERICULTURA',
    } as never;

    // Ignora silenciosamente quando isCurrent retorna false
    authService.saveSession(validSession, false, { isCurrent: () => false });
    expect(sessionStorage.getItem('user_session')).toBeNull();

    // Ignora silenciosamente quando requestId não é o atual
    authService.saveSession(validSession, false, { requestId: -999 });
    expect(sessionStorage.getItem('user_session')).toBeNull();

    // Token vazio lança erro
    expect(() =>
      authService.saveSession({ ...(validSession as Record<string, unknown>), token: '   ' } as never),
    ).toThrow(/Sessão inválida/i);

    // JWT expirado lança erro
    const expiredPayload = btoa(JSON.stringify({ sub: 'u', role: 'ALUNO', exp: 1 }));
    expect(() =>
      authService.saveSession({
        ...(validSession as Record<string, unknown>),
        token: `hdr.${expiredPayload}.sig`,
      } as never),
    ).toThrow(/Token expirado ou malformado/i);
  });
});
