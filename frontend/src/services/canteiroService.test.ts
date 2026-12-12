import { describe, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from './apiClient';
import { canteiroService, FichaCampoApi } from './canteiroService';

const ficha: FichaCampoApi = {
  canteiroId: 'canteiro-1',
  grupo: 'Grupo 1',
  turma: 'Turma A',
  canteiroCodigo: 'C01',
  cultura: 'Alface',
  variedade: 'Crespa',
  dataPlantio: '2026-10-01',
  espacamento: '0,2 m x 0,1 m',
  plantasPorCanteiro: '50',
  previsaoColheita: '10/12/2026',
  adubacao: 'Composto',
  controlePragas: 'Inspeção',
  limpaCapina: 'Manual',
  obs: 'Observações',
  statusEntrega: 'entregue',
  dataEntrega: '2026-10-02',
  vistoAssinado: false,
  dataVisto: null,
  parecer: null,
  updatedAt: null,
  updatedBy: null,
  persistida: true,
  modeloCultivoId: 'modelo-1',
  areaCanteiroM2: 8,
  plantasPorCanteiroValor: 50,
  previsaoKg: null,
};

describe('canteiroService ficha API', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('busca a ficha persistida pelo identificador do canteiro', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(ficha);

    await expect(canteiroService.getFicha('canteiro-1')).resolves.toEqual(ficha);
    expect(apiClient.get).toHaveBeenCalledWith('/canteiros/canteiro-1/ficha');
  });

  it('busca o histórico de alterações compartilhado do canteiro', async () => {
    const historico = [{
      id: 'evento-1',
      dataHora: '2026-11-11T12:00:00Z',
      autorNome: 'Maria Silva',
      autorPapel: 'ALUNO',
      alteracoes: [{ campo: 'cultura', valorAnterior: 'Alface', valorNovo: 'Batata' }],
    }];
    vi.spyOn(apiClient, 'get').mockResolvedValue(historico);

    await expect(canteiroService.getHistorico('canteiro-1')).resolves.toEqual(historico);
    expect(apiClient.get).toHaveBeenCalledWith('/canteiros/canteiro-1/historico');
  });

  it('persiste somente os campos de produção via PUT sem campos de aprovação ou status', async () => {
    vi.spyOn(apiClient, 'put').mockResolvedValue(ficha);

    await expect(canteiroService.saveFicha('canteiro-1', ficha)).resolves.toEqual(ficha);
    expect(apiClient.put).toHaveBeenCalledWith('/canteiros/canteiro-1/ficha', {
      grupo: ficha.grupo,
      turma: ficha.turma,
      canteiroCodigo: ficha.canteiroCodigo,
      cultura: ficha.cultura,
      dataPlantio: ficha.dataPlantio,
      espacamento: ficha.espacamento,
      plantasPorCanteiro: ficha.plantasPorCanteiro,
      adubacao: ficha.adubacao,
      controlePragas: ficha.controlePragas,
      limpaCapina: ficha.limpaCapina,
      obs: ficha.obs,
      modeloCultivoId: ficha.modeloCultivoId,
      areaCanteiroM2: ficha.areaCanteiroM2,
      plantasPorCanteiroValor: ficha.plantasPorCanteiroValor,
    });
    const chamadas = vi.mocked(apiClient.put).mock.calls;
    const payload = chamadas[chamadas.length - 1]?.[1] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('statusEntrega');
    expect(payload).not.toHaveProperty('dataEntrega');
    expect(payload).not.toHaveProperty('vistoAssinado');
    expect(payload).not.toHaveProperty('dataVisto');
    expect(payload).not.toHaveProperty('parecer');
    expect(payload).not.toHaveProperty('variedade');
  });

  it('entrega uma ficha por endpoint separado', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue(ficha);

    await expect(canteiroService.entregarFicha('canteiro-1')).resolves.toEqual(ficha);
    expect(apiClient.post).toHaveBeenCalledWith('/canteiros/canteiro-1/ficha/entrega');
  });

  it('devolve uma ficha entregue por endpoint separado', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue(ficha);

    await expect(canteiroService.devolverFicha('canteiro-1', 'Corrigir espacamento')).resolves.toEqual(ficha);
    expect(apiClient.post).toHaveBeenCalledWith('/canteiros/canteiro-1/ficha/devolucao', {
      justificativa: 'Corrigir espacamento',
    });
  });

  it('aprova uma ficha por endpoint separado', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue(ficha);

    await expect(canteiroService.aprovarFicha('canteiro-1', 'Boa condução')).resolves.toEqual(ficha);
    expect(apiClient.post).toHaveBeenCalledWith('/canteiros/canteiro-1/ficha/aprovacao', {
      parecer: 'Boa condução',
    });
  });

  it('reabre uma ficha aprovada por endpoint separado', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue(ficha);

    await expect(canteiroService.reabrirFicha('canteiro-1', 'Inicio ciclo 2')).resolves.toEqual(ficha);
    expect(apiClient.post).toHaveBeenCalledWith('/canteiros/canteiro-1/ficha/reabertura', {
      justificativa: 'Inicio ciclo 2',
    });
  });

  it('consulta ciclos arquivados do canteiro', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue([]);

    await expect(canteiroService.getCiclos('canteiro-1')).resolves.toEqual([]);
    expect(apiClient.get).toHaveBeenCalledWith('/canteiros/canteiro-1/ciclos');
  });

  it('consulta getCanteiros, getModelosCultivo, updateModeloCultivo, getResponsaveis, getAlunos e saveResponsaveis', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue([]);
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({ id: 'modelo-1' });

    await canteiroService.getCanteiros();
    expect(getSpy).toHaveBeenCalledWith('/canteiros');

    await canteiroService.getModelosCultivo();
    expect(getSpy).toHaveBeenCalledWith('/modelos-cultivo');

    await canteiroService.getResponsaveis('c-01');
    expect(getSpy).toHaveBeenCalledWith('/canteiros/c-01/responsaveis');

    await canteiroService.getAlunos();
    expect(getSpy).toHaveBeenCalledWith('/usuarios/alunos');

    const modeloPayload = {
      versao: 0,
      cultura: 'Alface',
      variedade: 'Crespa',
      espacamentoLinhasM: 0.25,
      espacamentoPlantasM: 0.25,
      produtividadeKgPorPlanta: 0.3,
      pesoMedioKgPorUnidade: null,
      pesoMedioKgPorPlanta: 0.3,
      unidadeProducao: 'KG' as const,
      fatorAproveitamento: 0.85,
      ativo: true,
    };
    await canteiroService.updateModeloCultivo('modelo-1', modeloPayload);
    expect(putSpy).toHaveBeenCalledWith('/modelos-cultivo/modelo-1', modeloPayload);

    await canteiroService.saveResponsaveis('c-01', ['aluno-1', 'aluno-2'], 0);
    expect(putSpy).toHaveBeenCalledWith('/canteiros/c-01/responsaveis', {
      alunoIds: ['aluno-1', 'aluno-2'],
      versao: 0,
      confirmarRemocao: false,
    });
  });
});
