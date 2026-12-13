import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AlunoAreaDetalheFruticulturaPage } from './AlunoAreaDetalheFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';

describe('AlunoAreaDetalheFruticulturaPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Discente Fruticultura',
        email: 'aluno.fruti@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'fruticultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
  });

  const renderPage = (areaId = 'banana') =>
    render(
      <MemoryRouter initialEntries={[`/fruticultura/aluno/areas/${areaId}`]}>
        <Routes>
          <Route
            path="/fruticultura/aluno/areas/:id"
            element={<AlunoAreaDetalheFruticulturaPage />}
          />
        </Routes>
      </MemoryRouter>
    );

  it('exibe plantas, registra novo manejo e apresenta histórico', async () => {
    vi.spyOn(fruticulturaService, 'buscarQuadra').mockResolvedValue({
      id: 'banana',
      codigo: 'BA',
      nome: 'Quadra Banana',
      uep: 'fruticultura',
      tipo: 'fruteira',
      tipoFruteira: 'banana',
      culturas: ['Banana Prata'],
      origemXPx: 10,
      origemYPx: 10,
      colunas: 5,
      linhas: 2,
      passoXPx: 10,
      passoYPx: 10,
      larguraPx: 10,
      alturaPx: 10,
      rotacaoGraus: 0,
      ativo: true,
      versao: 1,
      plantas: [],
      responsaveis: [{ id: 'a-1', nome: 'Discente Fruticultura', email: 'aluno.fruti@discente.ifpe.edu.br' }],
      podeEditar: false,
    });
    vi.spyOn(fruticulturaService, 'listarPlantas').mockResolvedValue([
      {
        id: 'pl-1',
        quadraId: 'banana',
        codigo: 'B-01',
        cultura: 'Banana Prata',
        coluna: 0,
        linha: 0,
        estado: 'ativa',
        versao: 0,
      },
    ]);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([]);
    const criarSpy = vi.spyOn(fruticulturaService, 'criarManejo').mockResolvedValue({
      id: 'm-1',
      quadraId: 'banana',
      plantaId: 'pl-1',
      tipo: 'poda',
      descricao: 'Desbaste de perfilhos',
      realizadoEm: '2026-10-01T12:00:00Z',
      situacao: 'concluido',
      responsavelId: 'a-1',
      responsavelNome: 'Discente Fruticultura',
    });

    renderPage('banana');

    expect(await screen.findByRole('heading', { name: 'Quadra Banana' })).toBeInTheDocument();
    expect(screen.getByText('B-01')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /registrar manejos/i }));
    fireEvent.click(screen.getByRole('button', { name: /salvar manejo/i }));
    expect(await screen.findByText(/descreva a atividade/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/planta \(opcional\)/i), {
      target: { value: 'pl-1' },
    });
    fireEvent.change(screen.getByLabelText(/descrição da atividade/i), {
      target: { value: 'Desbaste de perfilhos' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar manejo/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledWith(
        'banana',
        expect.objectContaining({
          plantaId: 'pl-1',
          tipo: 'poda',
          descricao: 'Desbaste de perfilhos',
        })
      );
    });
    expect(await screen.findByText('Desbaste de perfilhos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /histórico/i }));
    expect(screen.getByText(/linha do tempo da área/i)).toBeInTheDocument();
  });

  it('exibe erro 403 quando tenta acessar quadra não vinculada', async () => {
    vi.spyOn(fruticulturaService, 'buscarQuadra').mockRejectedValue(
      new ApiError('Acesso negado a esta quadra', 403)
    );
    vi.spyOn(fruticulturaService, 'listarPlantas').mockResolvedValue([]);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([]);

    renderPage('manga');

    expect(await screen.findByText(/Acesso negado a esta quadra/i)).toBeInTheDocument();
  });
});
