import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ColheitaFruticulturaPage } from './ColheitaFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';
import { QuadraPomarApi } from '../../../../types/fruticultura';

describe('ColheitaFruticulturaPage', () => {
  const quadraMock: QuadraPomarApi = {
    id: 'goiaba-1',
    codigo: 'GO1',
    nome: 'Goiaba',
    uep: 'fruticultura',
    tipo: 'fruteira',
    tipoFruteira: 'goiaba',
    culturas: ['Goiaba'],
    origemXPx: 0,
    origemYPx: 0,
    colunas: 5,
    linhas: 5,
    passoXPx: 10,
    passoYPx: 10,
    larguraPx: 10,
    alturaPx: 10,
    rotacaoGraus: 0,
    ativo: true,
    versao: 1,
    plantas: [],
    responsaveis: [],
    podeEditar: true,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Docente Fruticultura',
        email: 'docente@exemplo.edu',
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

  it('deve listar colheitas, filtrar por busca, validar formulário e registrar nova colheita', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([quadraMock]);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([
      {
        id: 'col-0',
        quadraId: 'goiaba-1',
        tipo: 'colheita',
        situacao: 'planejado',
        descricao: 'Colheita planejada de goiaba.',
        realizadoEm: '2026-09-10T10:00:00.000Z',
        responsavelId: 'p1',
        responsavelNome: 'Docente Fruticultura',
      },
    ]);
    const criarSpy = vi.spyOn(fruticulturaService, 'criarManejo').mockResolvedValue({
      id: 'col-1',
      quadraId: 'goiaba-1',
      tipo: 'colheita',
      situacao: 'concluido',
      descricao: 'Colheita de 40 caixas de goiaba.',
      realizadoEm: '2026-09-12T10:00:00.000Z',
      responsavelId: 'p1',
      responsavelNome: 'Docente Fruticultura',
    });

    render(
      <MemoryRouter>
        <ColheitaFruticulturaPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Colheita planejada de goiaba.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /registrar colheita/i }));
    fireEvent.click(screen.getByRole('button', { name: /salvar colheita/i }));
    expect(screen.getByText(/informe a descrição da colheita/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/descrição da colheita/i), {
      target: { value: 'Colheita de 40 caixas de goiaba.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar colheita/i }));

    await waitFor(() => expect(criarSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Colheita de 40 caixas de goiaba.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/buscar colheita/i), { target: { value: '40 caixas' } });
    expect(screen.queryByText('Colheita planejada de goiaba.')).not.toBeInTheDocument();
  });

  it('deve exibir erro da API e permitir tentar novamente', async () => {
    const spy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockRejectedValueOnce(new ApiError('Falha no servidor.', 500))
      .mockResolvedValueOnce([quadraMock]);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([]);

    render(
      <MemoryRouter>
        <ColheitaFruticulturaPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/não foi possível carregar as colheitas/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByText(/nenhum registro de colheita encontrado/i)).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('SEGURANÇA: deve bloquear acesso para ALUNO ou PROFESSOR de outra UEP', () => {
    const spy = vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-oleri',
        nome: 'Prof Olericultura',
        email: 'docente@exemplo.edu',
        role: 'PROFESSOR',
        uep: 'olericultura',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter>
        <ColheitaFruticulturaPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});
