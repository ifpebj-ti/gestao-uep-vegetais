import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient, ApiError } from './apiClient';
import { turmaService } from './turmaService';
import { invitationService } from './invitationService';
import { authService } from './authService';
import { canteiroService } from './canteiroService';
import { fruticulturaService } from './fruticulturaService';
import {
  canteiroLayoutService,
  calcularVerticesTerreno,
  gerarProximoCodigoDisponivel,
  isTipoInfraestrutura,
  normalizarRotacaoRad,
  tipoApiParaSetor,
  tipoFormatoParaApi,
  tipoSetorParaApi,
} from './canteiroLayoutService';
import {
  calcularGeometriaQuadra,
  isQuadraEquipamento,
  pxParaMundo,
  totalPlantas,
  QuadraPomar,
} from '../modules/fruticultura/data/pomarData';

describe('Services & Geometry Extra Coverage Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('cobre pomarData: totalPlantas, isQuadraEquipamento, pxParaMundo e calcularGeometriaQuadra', () => {
    const quadra: QuadraPomar = {
      id: 'q1',
      codigo: 'Q1',
      nome: 'Goiaba',
      culturas: ['Goiaba'],
      tipoFruteira: 'goiaba',
      tipo: 'fruteira',
      origemPx: { x: 100, y: 200 },
      colunas: 2,
      linhas: 3,
      passoX: 20,
      passoY: 25,
      larguraPx: 15,
      alturaPx: 15,
      rotacaoGraus: 90,
    };

    expect(totalPlantas(quadra)).toBe(6);
    expect(totalPlantas({ ...quadra, tipo: 'equipamento' })).toBe(0);
    expect(isQuadraEquipamento(quadra)).toBe(false);
    expect(isQuadraEquipamento({ tipo: 'equipamento' })).toBe(true);

    const ponto = pxParaMundo(452.5, 372.5);
    expect(ponto.x).toBeCloseTo(0);
    expect(ponto.z).toBeCloseTo(0);

    const geom = calcularGeometriaQuadra(quadra);
    expect(geom.plantas).toHaveLength(6);
    expect(geom.largura).toBeGreaterThan(0);
    expect(geom.profundidade).toBeGreaterThan(0);
    expect(geom.rotacaoY).toBeCloseTo(-Math.PI / 2);
  });

  it('cobre turmaService: listarTurmasApi, criarTurmaApi e entrarPorCodigoApi com validações', async () => {
    const turma = {
      id: 't1',
      codigo: 'AB12CD34',
      nome: 'Turma 1',
      professorId: 'p1',
      professorNome: 'Prof',
      uep: 'olericultura' as const,
      anoSemestre: '2026.2',
      quantidadeAlunos: 0,
      criadaEm: '2026-12-14T00:00:00Z',
    };

    vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce([turma])
      .mockResolvedValueOnce({ invalido: true } as unknown as never[]);

    expect(await turmaService.listarTurmasApi()).toEqual([turma]);
    await expect(turmaService.listarTurmasApi()).rejects.toBeInstanceOf(ApiError);

    vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce(turma)
      .mockResolvedValueOnce(turma);

    expect(await turmaService.criarTurmaApi({ nome: 'Turma 1', anoSemestre: '2026.2' })).toEqual(turma);
    await expect(turmaService.criarTurmaApi({ nome: '', anoSemestre: '2026.2' })).rejects.toThrow(/nome da turma/i);
    await expect(turmaService.criarTurmaApi({ nome: 'a'.repeat(121), anoSemestre: '2026.2' })).rejects.toThrow(/120/);
    await expect(turmaService.criarTurmaApi({ nome: 'T', anoSemestre: '' })).rejects.toThrow(/ano\/semestre/i);
    await expect(turmaService.criarTurmaApi({ nome: 'T', anoSemestre: 'a'.repeat(21) })).rejects.toThrow(/20/);

    expect(await turmaService.entrarPorCodigoApi('ab12cd34')).toEqual(turma);
    await expect(turmaService.entrarPorCodigoApi('curto')).rejects.toThrow(/8 letras/i);
  });

  it('cobre invitationService: acceptProfessorInvitation', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ message: 'OK' });
    const res = await invitationService.acceptProfessorInvitation('tok-1', 'Senha123!');
    expect(res.message).toBe('OK');
    expect(postSpy).toHaveBeenCalledWith(
      '/auth/convites-professor/aceitar',
      { token: 'tok-1', senha: 'Senha123!' },
      { skipAuth: true }
    );
  });

  it('cobre authService: MFA status/setup/enable/disable, changeInitialPassword e getRawStoredToken', async () => {
    localStorage.clear();
    sessionStorage.clear();
    expect(authService.getRawStoredToken()).toBeNull();
    await expect(authService.getMfaStatus()).rejects.toThrow(/entrar novamente/i);

    authService.saveSession(
      { token: 'tok-abc', nome: 'U', email: 'u@belojardim.ifpe.edu.br', role: 'PROFESSOR' },
      true
    );
    expect(authService.getRawStoredToken()).toBe('tok-abc');

    const okJson = (body: unknown) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/auth/csrf')) return okJson({ headerName: 'X-XSRF-TOKEN', token: 'csrf-tok' });
      if (url.includes('/auth/mfa/status')) return okJson({ enabled: true });
      if (url.includes('/auth/mfa/setup')) return okJson({ secret: 'SEC', otpauthUri: 'otp://', qrCodeSvg: '<svg/>' });
      if (url.includes('/auth/mfa/enable')) return okJson({ recoveryCodes: ['AAAA-BBBB-CCCC-DDDD'] });
      if (url.includes('/auth/mfa/disable')) return okJson({ message: 'Desativado' });
      if (url.includes('/auth/troca-senha-inicial')) return okJson({ message: 'Trocada' });
      return okJson({});
    });

    expect((await authService.getMfaStatus()).enabled).toBe(true);
    expect((await authService.startMfaSetup()).secret).toBe('SEC');
    expect((await authService.enableMfa('123456')).recoveryCodes).toHaveLength(1);
    await expect(authService.disableMfa('123456')).resolves.toBeUndefined();
    await expect(authService.changeInitialPassword('old', 'new123', 'new123')).resolves.toBeUndefined();

    // Erros HTTP nas chamadas MFA e troca de senha
    const errJson = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/auth/csrf')) return okJson({ headerName: 'X-XSRF-TOKEN', token: 'csrf-tok' });
      return errJson(400, { erro: 'Falha MFA' });
    });

    await expect(authService.getMfaStatus()).rejects.toThrow('Falha MFA');
    await expect(authService.startMfaSetup()).rejects.toThrow('Falha MFA');
    await expect(authService.enableMfa('000000')).rejects.toThrow('Falha MFA');
    await expect(authService.disableMfa('000000')).rejects.toThrow('Falha MFA');
    await expect(authService.changeInitialPassword('old', 'new123', 'new123')).rejects.toThrow('Falha MFA');
  });

  it('cobre canteiroLayoutService: helpers, conversores, duplicar, remover e terreno', async () => {
    expect(isTipoInfraestrutura(null)).toBe(false);
    expect(isTipoInfraestrutura('composteira')).toBe(true);
    expect(isTipoInfraestrutura('hortalica')).toBe(false);

    expect(normalizarRotacaoRad(null)).toBe(0);
    expect(normalizarRotacaoRad(Number.NaN)).toBe(0);
    expect(normalizarRotacaoRad(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2, 3);
    expect(normalizarRotacaoRad(Math.PI * 2)).toBe(0);

    expect(tipoSetorParaApi('medicinal')).toBe('MEDICINAL');
    expect(tipoSetorParaApi('composteira')).toBe('COMPOSTEIRA');
    expect(tipoSetorParaApi('agua')).toBe('AGUA');
    expect(tipoSetorParaApi('minhocario')).toBe('MINHOCARIO');
    expect(tipoSetorParaApi('recepcao')).toBe('RECEPCAO');
    expect(tipoSetorParaApi('hortalica')).toBe('HORTALICA');

    expect(tipoApiParaSetor('MEDICINAL')).toBe('medicinal');
    expect(tipoApiParaSetor('DESCONHECIDO')).toBe('hortalica');

    expect(tipoFormatoParaApi('real_uep')).toBe('REAL_UEP');
    expect(tipoFormatoParaApi('personalizado')).toBe('PERSONALIZADO');
    expect(tipoFormatoParaApi('retangular')).toBe('RETANGULAR');

    const vertsCustom = calcularVerticesTerreno({
      uep: 'olericultura',
      nomeArea: 'Custom',
      largura: 40,
      comprimento: 60,
      origemX: 0,
      origemZ: 0,
      espacamentoGrade: 1,
      tipoFormato: 'personalizado',
      areaTotalM2: 2400,
      versao: 0,
      vertices: [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 5, z: 10 }],
    });
    expect(vertsCustom).toHaveLength(3);

    expect(gerarProximoCodigoDisponivel('C01', [{ codigo: 'C01' }, { codigo: 'C02' }])).toBe('C03');
    expect(gerarProximoCodigoDisponivel('ESP', [{ codigo: 'ESP-1' }])).toBe('ESP-2');

    vi.spyOn(canteiroService, 'desativarCanteiro').mockResolvedValueOnce(undefined);
    await expect(canteiroLayoutService.removerCanteiro('c-01', 1)).resolves.toBeUndefined();

    await expect(
      canteiroLayoutService.duplicarCanteiro(
        { id: 'c-infra', codigo: 'INFRA', tipo: 'composteira', posicao: { x: 0, z: 0, largura: 2, comprimento: 2 } } as never,
        []
      )
    ).rejects.toThrow(/infraestrutura não podem ser duplicados/i);
  });

  it('cobre fruticulturaService: métodos de terreno, quadra, plantas, manejos e equipamentos', async () => {
    const terreno = {
      uep: 'fruticultura',
      nomeArea: 'Pomar',
      largura: 100,
      comprimento: 80,
      origemX: 0,
      origemZ: 0,
      espacamentoGrade: 2,
      tipoFormato: 'RETANGULAR',
      areaTotalM2: 8000,
      versao: 0,
    };
    const entidade = { id: 'e-1', codigo: 'Q1' };

    vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce(terreno)
      .mockResolvedValueOnce(entidade)
      .mockResolvedValueOnce([entidade])
      .mockResolvedValueOnce([entidade])
      .mockResolvedValueOnce([entidade]);
    vi.spyOn(apiClient, 'put')
      .mockResolvedValueOnce(terreno)
      .mockResolvedValueOnce([entidade])
      .mockResolvedValueOnce(entidade)
      .mockResolvedValueOnce(entidade);
    vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce(entidade)
      .mockResolvedValueOnce(entidade)
      .mockResolvedValueOnce(entidade);
    vi.spyOn(apiClient, 'delete').mockResolvedValue(undefined);

    expect((await fruticulturaService.obterTerreno()).nomeArea).toBe('Pomar');
    expect((await fruticulturaService.buscarQuadra('q-1')).id).toBe('e-1');
    expect(await fruticulturaService.listarPlantas('q-1')).toHaveLength(1);
    expect(await fruticulturaService.listarManejos('q-1')).toHaveLength(1);
    expect(await fruticulturaService.listarEquipamentos()).toHaveLength(1);

    expect((await fruticulturaService.atualizarTerreno(terreno as never)).nomeArea).toBe('Pomar');
    expect(await fruticulturaService.substituirResponsaveis('q-1', { responsaveisIds: [] } as never)).toHaveLength(1);
    expect((await fruticulturaService.atualizarPlanta('p-1', {} as never)).id).toBe('e-1');
    expect((await fruticulturaService.atualizarEquipamento('eq-1', {} as never)).id).toBe('e-1');

    expect((await fruticulturaService.criarPlanta('q-1', {} as never)).id).toBe('e-1');
    expect((await fruticulturaService.criarManejo('q-1', {} as never)).id).toBe('e-1');
    expect((await fruticulturaService.criarEquipamento({} as never)).id).toBe('e-1');

    await expect(fruticulturaService.removerManejo('m-1')).resolves.toBeUndefined();
    await expect(fruticulturaService.removerQuadra('q-1')).resolves.toBeUndefined();
  });
});
