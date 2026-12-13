import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoAreasFruticulturaPage } from './AlunoAreasFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';

describe('AlunoAreasFruticulturaPage', () => {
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

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/areas']}>
        <AlunoAreasFruticulturaPage />
      </MemoryRouter>
    );

  it('lista apenas áreas produtivas vinculadas e permite busca e filtro por fruteira', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      {
        id: 'goiaba-1',
        codigo: 'GO1',
        nome: 'Quadra Goiaba',
        uep: 'fruticultura',
        tipo: 'fruteira',
        tipoFruteira: 'goiaba',
        culturas: ['Goiaba'],
        origemXPx: 10,
        origemYPx: 10,
        colunas: 4,
        linhas: 2,
        passoXPx: 10,
        passoYPx: 10,
        larguraPx: 10,
        alturaPx: 10,
        rotacaoGraus: 0,
        ativo: true,
        versao: 1,
        plantas: [
          {
            id: 'p-1',
            quadraId: 'goiaba-1',
            codigo: 'G-01',
            cultura: 'Goiaba',
            coluna: 0,
            linha: 0,
            estado: 'ativa',
            versao: 0,
          },
        ],
        responsaveis: [
          { id: 'a-1', nome: 'Discente Fruticultura', email: 'aluno.fruti@discente.ifpe.edu.br' },
        ],
        podeEditar: false,
      },
      {
        id: 'manga-nao-designada',
        codigo: 'MA',
        nome: 'Quadra Manga Não Designada',
        uep: 'fruticultura',
        tipo: 'fruteira',
        tipoFruteira: 'manga',
        culturas: ['Manga'],
        origemXPx: 20,
        origemYPx: 20,
        colunas: 3,
        linhas: 2,
        passoXPx: 10,
        passoYPx: 10,
        larguraPx: 10,
        alturaPx: 10,
        rotacaoGraus: 0,
        ativo: true,
        versao: 1,
        plantas: [],
        responsaveis: [],
        podeEditar: false,
      },
      {
        id: 'sala-equipamento',
        codigo: 'EQ',
        nome: 'Sala de Equipamentos',
        uep: 'fruticultura',
        tipo: 'equipamento',
        tipoFruteira: 'equipamento',
        culturas: [],
        origemXPx: 0,
        origemYPx: 0,
        colunas: 1,
        linhas: 1,
        passoXPx: 0,
        passoYPx: 0,
        larguraPx: 10,
        alturaPx: 10,
        rotacaoGraus: 0,
        ativo: true,
        versao: 1,
        plantas: [],
        responsaveis: [],
        podeEditar: false,
      },
    ]);

    renderPage();

    expect(await screen.findByText('Quadra Goiaba')).toBeInTheDocument();
    expect(screen.queryByText('Quadra Manga Não Designada')).not.toBeInTheDocument();
    expect(screen.queryByText('Sala de Equipamentos')).not.toBeInTheDocument();
    expect(screen.getByText('1 ativas')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/buscar área produtiva/i), {
      target: { value: 'uva' },
    });
    expect(screen.getByText(/nenhuma área encontrada para o filtro/i)).toBeInTheDocument();
  });

  it('trata erro 403 quando aluno não possui vínculo ativo', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockRejectedValue(
      new ApiError('Sem vínculo ativo', 403)
    );

    renderPage();

    expect(await screen.findByText(/Sem vínculo ativo no Pomar/i)).toBeInTheDocument();
  });

  it('bloqueia acesso para aluno de olericultura', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-oleri',
        nome: 'Aluno Oleri',
        email: 'oleri@discente.ifpe.edu.br',
        role: 'ALUNO',
        uep: 'olericultura',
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
  });
});
