import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { GestaoAreasPage } from './GestaoAreasPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { QuadraPomarApi } from '../../../../types/fruticultura';
import { ApiError } from '../../../../services/apiClient';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('GestaoAreasPage', () => {
  const areaCoco: QuadraPomarApi = {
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
    responsaveis: [{ id: 'a1', nome: 'Discente Teste', email: 'aluno@exemplo.edu' }],
    podeEditar: true,
  };

  const salaEquip: QuadraPomarApi = {
    ...areaCoco,
    id: 'sala-equipamento',
    codigo: 'EQ',
    nome: 'Sala de equipamento',
    tipo: 'equipamento',
    tipoFruteira: 'equipamento',
    culturas: ['Infraestrutura'],
    responsaveis: [],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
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

  it('deve listar áreas produtivas ignorando infraestrutura e navegar para detalhes', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([areaCoco, salaEquip]);

    render(
      <MemoryRouter>
        <GestaoAreasPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Coco' })).toBeInTheDocument();
    expect(screen.queryByText('Sala de equipamento')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /gerenciar área/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/fruticultura/professor/areas/coco');
  });

  it('deve exibir erro da API e permitir tentar novamente', async () => {
    const spy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockRejectedValueOnce(new ApiError('Erro de conexão.', 500))
      .mockResolvedValueOnce([areaCoco]);

    render(
      <MemoryRouter>
        <GestaoAreasPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/não foi possível carregar as áreas/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByRole('heading', { name: 'Coco' })).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('SEGURANÇA: deve bloquear acesso se usuário não for PROFESSOR de Fruticultura', () => {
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
        <GestaoAreasPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});
