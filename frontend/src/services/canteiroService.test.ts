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

  it('persiste os campos editáveis via PUT e retorna a ficha do servidor', async () => {
    vi.spyOn(apiClient, 'put').mockResolvedValue(ficha);

    await expect(canteiroService.saveFicha('canteiro-1', ficha)).resolves.toEqual(ficha);
    expect(apiClient.put).toHaveBeenCalledWith('/canteiros/canteiro-1/ficha', {
      grupo: ficha.grupo,
      turma: ficha.turma,
      canteiroCodigo: ficha.canteiroCodigo,
      cultura: ficha.cultura,
      variedade: ficha.variedade,
      dataPlantio: ficha.dataPlantio,
      espacamento: ficha.espacamento,
      plantasPorCanteiro: ficha.plantasPorCanteiro,
      previsaoColheita: ficha.previsaoColheita,
      adubacao: ficha.adubacao,
      controlePragas: ficha.controlePragas,
      limpaCapina: ficha.limpaCapina,
      obs: ficha.obs,
      statusEntrega: ficha.statusEntrega,
      dataEntrega: ficha.dataEntrega,
      vistoAssinado: ficha.vistoAssinado,
      dataVisto: ficha.dataVisto,
      parecer: ficha.parecer,
      modeloCultivoId: ficha.modeloCultivoId,
      areaCanteiroM2: ficha.areaCanteiroM2,
      plantasPorCanteiroValor: ficha.plantasPorCanteiroValor,
    });
  });

  it('executa operações de layout, terreno, modelos e responsáveis usando as rotas corretas da API', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue([]);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ id: 'c-1' });
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({ id: 'c-1' });
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue(undefined);

    await canteiroService.listarCanteiros();
    expect(getSpy).toHaveBeenCalledWith('/canteiros');

    await canteiroService.buscarCanteiro('c/01');
    expect(getSpy).toHaveBeenCalledWith('/canteiros/c%2F01');

    const payloadCriacao = {
      codigo: 'C99',
      nome: 'Canteiro 99',
      tipo: 'HORTALICA' as const,
      setor: 'Setor Norte',
      posicao: { x: 1, z: 2, largura: 1.2, comprimento: 4, rotacao: 0 },
    };
    await canteiroService.criarCanteiro(payloadCriacao);
    expect(postSpy).toHaveBeenCalledWith('/canteiros', payloadCriacao);

    await canteiroService.atualizarCanteiro('c-99', { ...payloadCriacao, versao: 2 });
    expect(putSpy).toHaveBeenCalledWith('/canteiros/c-99', { ...payloadCriacao, versao: 2 });

    await expect(canteiroService.desativarCanteiro('c-99', 2)).resolves.toBeUndefined();
    expect(deleteSpy).toHaveBeenCalledWith('/canteiros/c-99?versao=2');

    await canteiroService.getTerrenoOlericultura();
    expect(getSpy).toHaveBeenCalledWith('/olericultura/terreno');

    const payloadTerreno = {
      nomeArea: 'UEP Olericultura',
      largura: 45,
      comprimento: 55,
      espacamentoGrade: 1,
      tipoFormato: 'REAL_UEP' as const,
      versao: 1,
    };
    await canteiroService.atualizarTerrenoOlericultura(payloadTerreno);
    expect(putSpy).toHaveBeenCalledWith('/olericultura/terreno', payloadTerreno);

    await canteiroService.getModelosCultivo();
    expect(getSpy).toHaveBeenCalledWith('/modelos-cultivo');

    await canteiroService.updateModeloCultivo('m-1', {
      cultura: 'Alface',
      variedade: 'Crespa',
      espacamentoLinhasM: 0.25,
      espacamentoPlantasM: 0.25,
      produtividadeKgPorPlanta: 0.3,
      pesoMedioKgPorUnidade: 0.3,
      pesoMedioKgPorPlanta: 0.3,
      unidadeProducao: 'KG',
      fatorAproveitamento: 0.9,
      ativo: true,
    });
    expect(putSpy).toHaveBeenCalledWith('/modelos-cultivo/m-1', expect.objectContaining({ cultura: 'Alface' }));

    await canteiroService.getResponsaveis('c-99');
    expect(getSpy).toHaveBeenCalledWith('/canteiros/c-99/responsaveis');

    await canteiroService.getAlunos();
    expect(getSpy).toHaveBeenCalledWith('/usuarios/alunos');

    await canteiroService.saveResponsaveis('c-99', ['a-1', 'a-2']);
    expect(putSpy).toHaveBeenCalledWith('/canteiros/c-99/responsaveis', { alunoIds: ['a-1', 'a-2'] });
  });
});
