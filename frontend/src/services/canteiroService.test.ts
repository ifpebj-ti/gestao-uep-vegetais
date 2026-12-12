import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('lista, cria e atualiza modelos de cultivo via API', async () => {
    const modeloInput = {
      cultura: 'Goiaba',
      variedade: 'Paluma',
      categoria: 'Frutífera',
      cicloDias: 180,
      espacamentoLinhasM: 4,
      espacamentoPlantasM: 4,
      produtividadeKgPorPlanta: 12,
      pesoMedioKgPorUnidade: null,
      pesoMedioKgPorPlanta: 12,
      unidadeProducao: 'KG' as const,
      fatorAproveitamento: 0.85,
      ativo: true,
    };
    const modeloCriado = { id: 'mod-1', versao: 0, ...modeloInput };

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce([modeloCriado]);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce(modeloCriado);
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValueOnce(modeloCriado);

    await expect(canteiroService.getModelosCultivo()).resolves.toEqual([modeloCriado]);
    expect(getSpy).toHaveBeenCalledWith('/modelos-cultivo');

    await expect(canteiroService.createModeloCultivo(modeloInput)).resolves.toEqual(modeloCriado);
    expect(postSpy).toHaveBeenCalledWith('/modelos-cultivo', modeloInput);

    await expect(canteiroService.updateModeloCultivo('mod-1', { ...modeloInput, versao: 0 })).resolves.toEqual(
      modeloCriado
    );
    expect(putSpy).toHaveBeenCalledWith('/modelos-cultivo/mod-1', { ...modeloInput, versao: 0 });
  });

  it('consulta e salva responsáveis e lista alunos da UEP via API', async () => {
    const alunos = [{ id: 'a1', nome: 'Discente Teste', email: 'aluno@exemplo.edu' }];
    const responsaveis = { responsaveis: alunos, versao: 0 };
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce(responsaveis)
      .mockResolvedValueOnce(alunos);
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue(responsaveis);

    await expect(canteiroService.getResponsaveis('c-01')).resolves.toEqual(responsaveis);
    expect(getSpy).toHaveBeenCalledWith('/canteiros/c-01/responsaveis');

    await expect(canteiroService.getAlunos()).resolves.toEqual(alunos);
    expect(getSpy).toHaveBeenCalledWith('/usuarios/alunos');

    await expect(canteiroService.saveResponsaveis('c-01', ['a1'], 0)).resolves.toEqual(responsaveis);
    expect(putSpy).toHaveBeenCalledWith('/canteiros/c-01/responsaveis', {
      alunoIds: ['a1'],
      versao: 0,
      confirmarRemocao: false,
    });
  });
});
