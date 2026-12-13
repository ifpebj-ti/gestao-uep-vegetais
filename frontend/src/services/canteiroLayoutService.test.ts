import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  canteiroLayoutService,
  calcularVerticesTerreno,
  gerarProximoCodigoDisponivel,
  normalizarRotacaoRad,
} from './canteiroLayoutService';
import {
  canteiroService,
  type CanteiroResumoApi,
  type TerrenoUepApi,
} from './canteiroService';

const canteiroApiBase = (overrides: Partial<CanteiroResumoApi> = {}): CanteiroResumoApi => ({
  id: 'c-01',
  codigo: 'C01',
  nome: 'Canteiro 01',
  tipo: 'HORTALICA',
  setor: 'Hortaliças Folhosas',
  posicao: { x: 5.0, z: -16.5, largura: 5.2, comprimento: 1.6, rotacao: 0 },
  areaM2: 8.32,
  ativo: true,
  versao: 0,
  atualizadoEm: '2026-12-07T10:00:00Z',
  cultura: 'Alface Crespa',
  categoria: 'hortalica',
  turma: 'Agronomia 2026.1',
  dataPlantio: '2026-11-01',
  cicloDias: 40,
  diasPlantio: 36,
  progressoCiclo: 90,
  statusCiclo: 'Em Crescimento',
  responsaveis: [],
  ...overrides,
});

const terrenoApiBase = (overrides: Partial<TerrenoUepApi> = {}): TerrenoUepApi => ({
  uep: 'olericultura',
  nomeArea: 'UEP Vegetais - Olericultura & Plantas Medicinais',
  largura: 32,
  comprimento: 60,
  origemX: -14.5,
  origemZ: -19.0,
  espacamentoGrade: 0.5,
  tipoFormato: 'RETANGULAR',
  areaTotalM2: 1920,
  versao: 0,
  atualizadoEm: '2026-12-07T10:00:00Z',
  ...overrides,
});

describe('canteiroLayoutService - Persistência via API PostgreSQL (sem localStorage)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('lista canteiros ativos exclusivamente da API e limpa chaves legadas do localStorage', async () => {
    localStorage.setItem('terrarium_canteiros_layout_v1', '[{"id":"falso"}]');
    localStorage.setItem('terrarium_terreno_dimensoes_v1', '{"largura":99}');
    vi.spyOn(canteiroService, 'listarCanteiros').mockResolvedValue([
      canteiroApiBase(),
      canteiroApiBase({ id: 'agua', codigo: 'AGUA', nome: 'Água', tipo: 'AGUA', cultura: null }),
    ]);

    const canteiros = await canteiroLayoutService.listarCanteiros();

    expect(canteiroService.listarCanteiros).toHaveBeenCalledOnce();
    expect(canteiros).toHaveLength(2);
    expect(canteiros[0].id).toBe('c-01');
    expect(canteiros[0].tipo).toBe('hortalica');
    expect(canteiros[0].versao).toBe(0);
    expect(canteiros[1].tipo).toBe('agua');
    expect(localStorage.getItem('terrarium_canteiros_layout_v1')).toBeNull();
    expect(localStorage.getItem('terrarium_terreno_dimensoes_v1')).toBeNull();
  });

  it('cria novo canteiro via POST /api/canteiros normalizando código, tipo e rotação', async () => {
    const spy = vi.spyOn(canteiroService, 'criarCanteiro').mockResolvedValue(
      canteiroApiBase({
        id: 'c-uuid-25',
        codigo: 'C25',
        nome: 'Canteiro 25',
        posicao: { x: 8.5, z: 12.0, largura: 2.0, comprimento: 8.0, rotacao: 1.5708 },
        areaM2: 16.0,
      }),
    );

    const novo = await canteiroLayoutService.adicionarCanteiro({
      codigo: ' c25 ',
      nome: 'Canteiro 25',
      tipo: 'hortalica',
      setor: 'Hortaliças Folhosas',
      posicao: { x: 8.5, z: 12.0, largura: 2.0, comprimento: 8.0, rotacao: Math.PI / 2 },
    });

    expect(spy).toHaveBeenCalledWith({
      codigo: 'C25',
      nome: 'Canteiro 25',
      tipo: 'HORTALICA',
      setor: 'Hortaliças Folhosas',
      posicao: { x: 8.5, z: 12, largura: 2, comprimento: 8, rotacao: 1.5708 },
    });
    expect(novo.id).toBe('c-uuid-25');
    expect(novo.areaM2).toBe(16);
  });

  it('atualiza canteiro enviando versão otimista via PUT /api/canteiros/{id}', async () => {
    const spy = vi.spyOn(canteiroService, 'atualizarCanteiro').mockResolvedValue(
      canteiroApiBase({
        versao: 1,
        posicao: { x: 10, z: 15, largura: 4, comprimento: 2, rotacao: 0 },
        areaM2: 8,
      }),
    );

    const atualizado = await canteiroLayoutService.atualizarCanteiro('c-01', {
      codigo: 'C01',
      nome: 'Canteiro 01',
      tipo: 'hortalica',
      setor: 'Hortaliças Folhosas',
      posicao: { x: 10, z: 15, largura: 4, comprimento: 2, rotacao: 0 },
      versao: 0,
    });

    expect(spy).toHaveBeenCalledWith(
      'c-01',
      expect.objectContaining({ versao: 0, tipo: 'HORTALICA' }),
    );
    expect(atualizado.versao).toBe(1);
    expect(atualizado.posicao.x).toBe(10);
  });

  it('desativa canteiro enviando versão obrigatória via DELETE /api/canteiros/{id}?versao=N', async () => {
    const spy = vi.spyOn(canteiroService, 'desativarCanteiro').mockResolvedValue(undefined);

    await canteiroLayoutService.removerCanteiro('c-01', 2);

    expect(spy).toHaveBeenCalledWith('c-01', 2);
  });

  it('duplica canteiro gerando próximo código livre e recusa duplicar infraestrutura', async () => {
    const spy = vi.spyOn(canteiroService, 'criarCanteiro').mockResolvedValue(
      canteiroApiBase({ id: 'c-uuid-03', codigo: 'C03', nome: 'Canteiro C03' }),
    );
    const c01 = (await Promise.resolve(canteiroApiBase())) && {
      id: 'c-01',
      codigo: 'C01',
      nome: 'Canteiro 01',
      setor: 'Folhosas',
      tipo: 'hortalica' as const,
      cultura: 'Alface',
      status: 'em_crescimento' as const,
      statusLabel: 'Em Crescimento',
      statusColor: '#0284c7',
      dataPlantio: '',
      diasPlantio: 0,
      diasPrevistosColheita: 0,
      umidadeSolo: 0,
      temperaturaSolo: '—',
      phSolo: 0,
      areaM2: 8.32,
      irrigacao: '',
      adubacao: '',
      turmaResponsavel: '',
      professorResponsavel: '',
      estudanteLider: '',
      observacoes: '',
      tarefasPendentes: [],
      versao: 0,
      posicao: { x: 5, z: -16.5, largura: 5.2, comprimento: 1.6, rotacao: 0 },
    };

    const duplicado = await canteiroLayoutService.duplicarCanteiro(
      c01,
      [c01, { ...c01, id: 'c-02', codigo: 'C02' }],
      { dx: 3, dz: 0 },
    );

    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'C03' }));
    expect(duplicado.codigo).toBe('C03');

    await expect(
      canteiroLayoutService.duplicarCanteiro({ ...c01, tipo: 'agua' }, [c01]),
    ).rejects.toThrow(/infraestrutura/i);
  });

  it('consulta e atualiza dimensões do terreno via API com versão otimista', async () => {
    vi.spyOn(canteiroService, 'getTerrenoOlericultura').mockResolvedValue(terrenoApiBase());
    const spyUpdate = vi.spyOn(canteiroService, 'atualizarTerrenoOlericultura').mockResolvedValue(
      terrenoApiBase({ largura: 40, comprimento: 70, areaTotalM2: 2800, versao: 1 }),
    );

    const terreno = await canteiroLayoutService.obterDimensoesTerreno();
    expect(terreno.largura).toBe(32);
    expect(terreno.versao).toBe(0);

    const atualizado = await canteiroLayoutService.atualizarDimensoesTerreno({
      nomeArea: 'UEP Expandida',
      largura: 40,
      comprimento: 70,
      espacamentoGrade: 0.5,
      tipoFormato: 'retangular',
      versao: 0,
    });
    expect(spyUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ largura: 40, comprimento: 70, versao: 0, tipoFormato: 'RETANGULAR' }),
    );
    expect(atualizado.versao).toBe(1);
    expect(atualizado.areaTotalM2).toBe(2800);
  });

  it('normaliza rotações acumuladas para o intervalo permitido pelo backend e gera códigos únicos', () => {
    expect(normalizarRotacaoRad(Math.PI * 2)).toBe(0);
    expect(normalizarRotacaoRad(Math.PI * 2.5)).toBeCloseTo(Math.PI / 2, 3);
    expect(normalizarRotacaoRad(-Math.PI / 2)).toBeCloseTo(Math.PI * 1.5, 3);

    expect(gerarProximoCodigoDisponivel('C01', [{ codigo: 'C01' }, { codigo: 'C02' }])).toBe('C03');

    const vertices = calcularVerticesTerreno({
      largura: 32,
      comprimento: 60,
      origemX: -14.5,
      origemZ: -19,
      versao: 0,
    });
    expect(vertices).toHaveLength(4);
    expect(vertices[0]).toEqual({ x: -14.5, z: -19 });
    expect(vertices[2]).toEqual({ x: 17.5, z: 41 });
  });
});
