import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './apiClient';
import { authService } from './authService';
import {
  brDateToIsoDate,
  equipamentoApiToMaterialCompat,
  FruticulturaConflictError,
  FruticulturaInvalidResponseError,
  fruticulturaService,
  isoDateToBrDate,
  materialCompatToEquipamentoInput,
  quadraApiToLayoutCompat,
  quadraLayoutCompatToInput,
} from './fruticulturaService';
import { EquipamentoPomarApi, QuadraPomarApi } from '../types/fruticultura';

function mockJsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function mockCsrfFetch(finalResponse: ReturnType<typeof mockJsonResponse>) {
  return vi
    .fn()
    .mockResolvedValueOnce(mockJsonResponse({ headerName: 'X-XSRF-TOKEN', token: 'csrf-token-test' }, 200))
    .mockResolvedValueOnce(finalResponse);
}

const quadraExemplo: QuadraPomarApi = {
  id: 'banana',
  codigo: 'BA',
  nome: 'Banana',
  uep: 'fruticultura',
  tipo: 'fruteira',
  tipoFruteira: 'banana',
  culturas: ['Banana'],
  origemXPx: 461,
  origemYPx: 58,
  colunas: 17,
  linhas: 4,
  passoXPx: 24.7,
  passoYPx: 22.8,
  larguraPx: 24,
  alturaPx: 21,
  rotacaoGraus: -3,
  ativo: true,
  versao: 2,
  plantas: [],
  responsaveis: [],
  podeEditar: true,
};

const equipamentoExemplo: EquipamentoPomarApi = {
  id: '00000000-0000-0000-0000-000000000601',
  uep: 'fruticultura',
  nome: 'Tesoura de Poda',
  categoria: 'ferramenta',
  quantidadeTotal: 18,
  quantidadeDisponivel: 15,
  unidade: 'unidades',
  estado: 'necessita_manutencao',
  localizacao: 'Armário A1',
  ultimaManutencao: '2026-11-10',
  ativo: true,
  versao: 1,
};

describe('fruticulturaService (integração real com apiClient + fetch)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    authService.saveSession({
      token: 'jwt-fruticultura-valido',
      nome: 'Prof. Fruticultura',
      email: 'prof.frut@belojardim.ifpe.edu.br',
      role: 'PROFESSOR',
      uep: 'fruticultura',
    });
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('resolve a URL final sem duplicar /api e envia Bearer token', async () => {
    const mockFetch = vi.fn().mockResolvedValue(mockJsonResponse([quadraExemplo]));
    vi.stubGlobal('fetch', mockFetch);

    const resultado = await fruticulturaService.listarQuadras();

    expect(resultado).toEqual([quadraExemplo]);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toMatch(/\/api\/fruticultura\/quadras$/);
    expect(url).not.toContain('/api/api/');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-fruticultura-valido');
  });

  it('encerra a sessão no 401 e propaga ApiError(401) sem fallback local', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockJsonResponse({ erro: 'Token expirado' }, 401)));

    await expect(fruticulturaService.listarQuadras()).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'UNAUTHORIZED',
    });
    expect(authService.isAuthenticated()).toBe(false);
  });

  it('propaga 403 e 404 preservando status e payload do backend', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockJsonResponse({ erro: 'Sem permissão' }, 403)));
    await expect(fruticulturaService.listarEquipamentos()).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(mockJsonResponse({ codigo: 'RECURSO_NAO_ENCONTRADO', erro: 'Ausente' }, 404))
    );
    await expect(fruticulturaService.buscarQuadra('nao-existe')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'RECURSO_NAO_ENCONTRADO',
    });
  });

  it('diferencia 409 CONFLITO_VERSAO, CODIGO_DUPLICADO e POSICAO_OCUPADA', async () => {
    vi.stubGlobal(
      'fetch',
      mockCsrfFetch(mockJsonResponse({ codigo: 'CONFLITO_VERSAO', erro: 'Recarregue os dados' }, 409))
    );
    try {
      await fruticulturaService.atualizarQuadra('banana', quadraLayoutCompatToInput(quadraApiToLayoutCompat(quadraExemplo)));
      expect.unreachable('Deveria lançar conflito de versão');
    } catch (error) {
      expect(error).toBeInstanceOf(FruticulturaConflictError);
      const conflict = error as FruticulturaConflictError;
      expect(conflict.code).toBe('CONFLITO_VERSAO');
      expect(conflict.isVersionConflict).toBe(true);
      expect(conflict.isDuplicateCode).toBe(false);
    }

    vi.stubGlobal(
      'fetch',
      mockCsrfFetch(mockJsonResponse({ codigo: 'CODIGO_DUPLICADO', erro: 'Código já cadastrado' }, 409))
    );
    try {
      await fruticulturaService.criarQuadra(quadraLayoutCompatToInput(quadraApiToLayoutCompat(quadraExemplo)));
      expect.unreachable('Deveria lançar duplicidade');
    } catch (error) {
      expect(error).toBeInstanceOf(FruticulturaConflictError);
      const conflict = error as FruticulturaConflictError;
      expect(conflict.code).toBe('CODIGO_DUPLICADO');
      expect(conflict.isDuplicateCode).toBe(true);
      expect(conflict.isVersionConflict).toBe(false);
    }

    vi.stubGlobal(
      'fetch',
      mockCsrfFetch(mockJsonResponse({ codigo: 'POSICAO_OCUPADA', erro: 'Posição ocupada' }, 409))
    );
    try {
      await fruticulturaService.criarPlanta('banana', {
        codigo: 'P-01',
        cultura: 'Banana',
        coluna: 0,
        linha: 0,
        estado: 'ativa',
      });
      expect.unreachable('Deveria lançar posição ocupada');
    } catch (error) {
      expect(error).toBeInstanceOf(FruticulturaConflictError);
      const conflict = error as FruticulturaConflictError;
      expect(conflict.code).toBe('POSICAO_OCUPADA');
      expect(conflict.isPositionOccupied).toBe(true);
    }
  });

  it('diferencia falha de rede de JSON malformado e contrato inválido', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('NetworkError')));
    await expect(fruticulturaService.listarQuadras()).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      })
    );
    await expect(fruticulturaService.listarQuadras()).rejects.toBeInstanceOf(FruticulturaInvalidResponseError);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockJsonResponse({ naoEhLista: true }, 200)));
    await expect(fruticulturaService.listarQuadras()).rejects.toBeInstanceOf(FruticulturaInvalidResponseError);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockJsonResponse({ semId: true }, 200)));
    await expect(fruticulturaService.buscarQuadra('banana')).rejects.toBeInstanceOf(
      FruticulturaInvalidResponseError
    );
  });

  it('executa todas as rotas de escrita, responsáveis, plantas, manejos e equipamentos com CSRF e URLs válidas', async () => {
    const responsaveis = [{ id: 'u-1', nome: 'Ana', email: 'ana@discente.ifpe.edu.br' }];
    vi.stubGlobal('fetch', mockCsrfFetch(mockJsonResponse(responsaveis, 200)));
    await expect(fruticulturaService.substituirResponsaveis('banana', { alunoIds: ['u-1'] })).resolves.toEqual(
      responsaveis
    );

    vi.stubGlobal('fetch', mockCsrfFetch(mockJsonResponse({}, 204)));
    await expect(fruticulturaService.removerQuadra('banana')).resolves.toBeUndefined();

    const planta = {
      id: 'p-1',
      quadraId: 'banana',
      codigo: 'P-01',
      cultura: 'Banana',
      coluna: 0,
      linha: 0,
      estado: 'ativa' as const,
      versao: 0,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockJsonResponse([planta], 200)));
    await expect(fruticulturaService.listarPlantas('banana')).resolves.toEqual([planta]);

    vi.stubGlobal('fetch', mockCsrfFetch(mockJsonResponse(planta, 200)));
    await expect(
      fruticulturaService.atualizarPlanta('p-1', {
        codigo: 'P-01',
        cultura: 'Banana',
        coluna: 0,
        linha: 0,
        estado: 'ativa',
        versao: 0,
      })
    ).resolves.toEqual(planta);

    const manejo = {
      id: 'm-1',
      quadraId: 'banana',
      plantaId: 'p-1',
      tipo: 'poda' as const,
      descricao: 'Poda',
      realizadoEm: '2026-11-10T10:00:00Z',
      situacao: 'concluido' as const,
      responsavelId: 'prof-1',
      responsavelNome: 'Prof',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockJsonResponse([manejo], 200)));
    await expect(fruticulturaService.listarManejos('banana')).resolves.toEqual([manejo]);

    vi.stubGlobal('fetch', mockCsrfFetch(mockJsonResponse(manejo, 201)));
    await expect(
      fruticulturaService.criarManejo('banana', {
        plantaId: 'p-1',
        tipo: 'poda',
        descricao: 'Poda',
        realizadoEm: '2026-11-10T10:00:00Z',
        situacao: 'concluido',
      })
    ).resolves.toEqual(manejo);

    vi.stubGlobal('fetch', mockCsrfFetch(mockJsonResponse(equipamentoExemplo, 201)));
    await expect(
      fruticulturaService.criarEquipamento(materialCompatToEquipamentoInput(equipamentoApiToMaterialCompat(equipamentoExemplo)))
    ).resolves.toEqual(equipamentoExemplo);

    vi.stubGlobal('fetch', mockCsrfFetch(mockJsonResponse(equipamentoExemplo, 200)));
    await expect(
      fruticulturaService.atualizarEquipamento(
        equipamentoExemplo.id,
        materialCompatToEquipamentoInput(equipamentoApiToMaterialCompat(equipamentoExemplo))
      )
    ).resolves.toEqual(equipamentoExemplo);

    vi.stubGlobal('fetch', mockCsrfFetch(mockJsonResponse({}, 204)));
    await expect(fruticulturaService.removerEquipamento(equipamentoExemplo.id)).resolves.toBeUndefined();
  });

  it('mapeia explicitamente contratos entre PR #257 e PR #227 preservando passo=0 e datas', () => {
    const salaApi: QuadraPomarApi = {
      ...quadraExemplo,
      id: 'sala-equipamento',
      codigo: 'EQ',
      tipo: 'equipamento',
      tipoFruteira: 'equipamento',
      colunas: 1,
      linhas: 1,
      passoXPx: 0,
      passoYPx: 0,
    };
    const layout = quadraApiToLayoutCompat(salaApi);
    expect(layout.origemPx).toEqual({ x: 461, y: 58 });
    expect(layout.passoX).toBe(0);
    expect(layout.passoY).toBe(0);
    expect(quadraLayoutCompatToInput(layout)).toMatchObject({
      origemXPx: 461,
      origemYPx: 58,
      passoXPx: 0,
      passoYPx: 0,
      versao: 2,
    });

    const material = equipamentoApiToMaterialCompat(equipamentoExemplo);
    expect(material.categoria).toBe('Ferramenta');
    expect(material.estado).toBe('Necessita Manutenção');
    expect(material.ultimaManutencao).toBe('10/11/2026');
    expect(materialCompatToEquipamentoInput(material)).toMatchObject({
      categoria: 'ferramenta',
      estado: 'necessita_manutencao',
      ultimaManutencao: '2026-11-10',
      versao: 1,
    });

    expect(isoDateToBrDate('2026-11-10')).toBe('10/11/2026');
    expect(brDateToIsoDate('10/11/2026')).toBe('2026-11-10');
    expect(brDateToIsoDate('2026-11-10')).toBe('2026-11-10');
    expect(() => brDateToIsoDate('31/02/2026')).toThrow(/Data inexistente/);
    expect(() => isoDateToBrDate('10/11/2026')).toThrow(/Data ISO inválida/);
  });

  it('garante que erros ApiError desconhecidos sejam propagados intactos', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockJsonResponse({ erro: 'Falha interna' }, 500)));
    const promise = fruticulturaService.listarQuadras();
    await expect(promise).rejects.toBeInstanceOf(ApiError);
    await expect(promise).rejects.toMatchObject({ status: 500 });
  });
});
