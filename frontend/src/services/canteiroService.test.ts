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
      versao: 0,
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

    await canteiroService.saveResponsaveis('c-99', ['a-1', 'a-2'], 0);
    expect(putSpy).toHaveBeenCalledWith('/canteiros/c-99/responsaveis', {
      alunoIds: ['a-1', 'a-2'],
      versao: 0,
      confirmarRemocao: false,
    });
  });

  it('cria um modelo de cultivo usando a rota persistida da API', async () => {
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
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(modeloCriado);

    await expect(canteiroService.createModeloCultivo(modeloInput)).resolves.toEqual(modeloCriado);
    expect(postSpy).toHaveBeenCalledWith('/modelos-cultivo', modeloInput);
  });
});
