import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from './apiClient';
import { FruticulturaConflictError, fruticulturaService } from './fruticulturaService';

describe('fruticulturaService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lista quadras usando somente o contrato autoritativo da API', async () => {
    const quadras = [{ id: 'banana', codigo: 'BA' }] as never[];
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue(quadras);

    await expect(fruticulturaService.listarQuadras()).resolves.toEqual(quadras);
    expect(get).toHaveBeenCalledWith('/api/fruticultura/quadras');
  });

  it('preserva uma lista vazia como estado vazio válido', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue([]);

    await expect(fruticulturaService.listarEquipamentos()).resolves.toEqual([]);
  });

  it('converte conflito 409 para erro específico sem fallback local', async () => {
    vi.spyOn(apiClient, 'put').mockRejectedValue(
      new ApiError('versão antiga', 409, { codigo: 'CONFLITO_VERSAO', erro: 'recarregue' })
    );

    await expect(
      fruticulturaService.atualizarQuadra('banana', {
        codigo: 'BA',
        nome: 'Banana',
        tipo: 'fruteira',
        tipoFruteira: 'banana',
        culturas: ['Banana'],
        origemXPx: 1,
        origemYPx: 1,
        colunas: 1,
        linhas: 1,
        passoXPx: 1,
        passoYPx: 1,
        larguraPx: 1,
        alturaPx: 1,
        rotacaoGraus: 0,
        versao: 0,
      })
    ).rejects.toBeInstanceOf(FruticulturaConflictError);
  });

  it('propaga erro de autorização para a tela exibir 403', async () => {
    const error = new ApiError('negado', 403, { erro: 'sem vínculo' });
    vi.spyOn(apiClient, 'get').mockRejectedValue(error);

    await expect(fruticulturaService.listarQuadras()).rejects.toBe(error);
  });
});
