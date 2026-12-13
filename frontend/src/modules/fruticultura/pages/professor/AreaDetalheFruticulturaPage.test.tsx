import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AreaDetalheFruticulturaPage } from './AreaDetalheFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { canteiroService } from '../../../../services/canteiroService';
import { turmaService } from '../../../../services/turmaService';
import { ApiError } from '../../../../services/apiClient';
import { QuadraPomarApi } from '../../../../types/fruticultura';

describe('AreaDetalheFruticulturaPage', () => {
  const quadraMock: QuadraPomarApi = {
    id: 'coco',
    codigo: 'CO',
    nome: 'Coco',
    uep: 'fruticultura',
    tipo: 'fruteira',
    tipoFruteira: 'coco',
    culturas: ['Coco'],
    origemXPx: 513,
    origemYPx: 280,
    colunas: 16,
    linhas: 3,
    passoXPx: 25.8,
    passoYPx: 27,
    larguraPx: 23,
    alturaPx: 23,
    rotacaoGraus: -3,
    ativo: true,
    versao: 1,
    plantas: [],
    responsaveis: [{ id: 'a1', nome: 'Aluno Pomar', email: 'aluno@exemplo.edu' }],
    podeEditar: true,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Docente Fruticultura',
        email: 'docente.fruti@exemplo.edu',
        role: 'PROFESSOR',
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

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/fruticultura/professor/areas/coco']}>
        <Routes>
          <Route
            path="/fruticultura/professor/areas/:id"
            element={<AreaDetalheFruticulturaPage />}
          />
        </Routes>
      </MemoryRouter>
    );

  it('deve exibir detalhes, salvar responsáveis, validar e registrar manejo e exibir histórico', async () => {
    vi.spyOn(fruticulturaService, 'buscarQuadra').mockResolvedValue(quadraMock);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getAlunos').mockResolvedValue([
      { id: 'a1', nome: 'Aluno Pomar', email: 'aluno@exemplo.edu' },
      { id: 'a2', nome: 'Discente Dois', email: 'aluno2@exemplo.edu' },
    ]);
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([
      {
        id: 't1',
        codigo: 'FRUT1234',
        nome: 'Fruticultura Geral',
        professorId: 'p1',
        professorNome: 'Docente',
        uep: 'fruticultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 5,
        criadaEm: '2026-09-01T10:00:00.000Z',
      },
    ]);
    const respSpy = vi.spyOn(fruticulturaService, 'substituirResponsaveis').mockResolvedValue([
      { id: 'a1', nome: 'Aluno Pomar', email: 'aluno@exemplo.edu' },
      { id: 'a2', nome: 'Discente Dois', email: 'aluno2@exemplo.edu' },
    ]);
    const criarManejoSpy = vi.spyOn(fruticulturaService, 'criarManejo').mockResolvedValue({
      id: 'm1',
      quadraId: 'coco',
      tipo: 'poda',
      situacao: 'concluido',
      descricao: 'Poda de limpeza nos coqueiros.',
      realizadoEm: '2026-09-10T10:00:00.000Z',
      responsavelId: 'p1',
      responsavelNome: 'Docente Fruticultura',
    });

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Coco' })).toBeInTheDocument();
    expect(screen.getByText(/fruticultura geral \(frut1234\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/discente dois/i));
    fireEvent.click(screen.getByRole('button', { name: /salvar responsáveis/i }));
    await waitFor(() =>
      expect(respSpy).toHaveBeenCalledWith('coco', { alunoIds: ['a1', 'a2'] })
    );
    expect(await screen.findByText(/alunos responsáveis atualizados com sucesso/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /atividades \(0\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /salvar registro/i }));
    expect(screen.getByText(/descreva a atividade realizada ou planejada/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/descrição/i), {
      target: { value: 'Poda de limpeza nos coqueiros.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar registro/i }));

    await waitFor(() => expect(criarManejoSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Poda de limpeza nos coqueiros.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /histórico/i }));
    expect(screen.getByText(/histórico de acompanhamento/i)).toBeInTheDocument();
    expect(screen.getByText('Poda de limpeza nos coqueiros.')).toBeInTheDocument();
  });

  it('deve alertar quando dados auxiliares (discentes/turmas) falharem sem ocultar a área', async () => {
    vi.spyOn(fruticulturaService, 'buscarQuadra').mockResolvedValue(quadraMock);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getAlunos').mockRejectedValue(new ApiError('Erro 500', 500));
    vi.spyOn(turmaService, 'listarTurmasApi').mockRejectedValue(new ApiError('Erro 500', 500));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Coco' })).toBeInTheDocument();
    expect(
      screen.getByText(/não foi possível carregar lista de discentes e turmas vinculadas/i)
    ).toBeInTheDocument();
  });

  it('deve exibir erro 403/500 da API e permitir tentar novamente', async () => {
    const spy = vi
      .spyOn(fruticulturaService, 'buscarQuadra')
      .mockRejectedValueOnce(new ApiError('Sem permissão nesta UEP.', 403))
      .mockResolvedValueOnce(quadraMock);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getAlunos').mockResolvedValue([]);
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText(/acesso negado/i)).toBeInTheDocument();
    expect(screen.getByText(/sem permissão nesta uep/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByRole('heading', { name: 'Coco' })).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('SEGURANÇA: deve bloquear acesso se usuário não for PROFESSOR de Fruticultura', () => {
    const spy = vi.spyOn(fruticulturaService, 'buscarQuadra').mockResolvedValue(quadraMock);
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Aluno',
        email: 'aluno@exemplo.edu',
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

    renderPage();
    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});
