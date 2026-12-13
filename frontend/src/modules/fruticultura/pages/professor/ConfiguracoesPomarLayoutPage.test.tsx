import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfiguracoesPomarLayoutPage } from './ConfiguracoesPomarLayoutPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { UepProvider } from '../../../../contexts/UepContext';
import {
  fruticulturaService,
  FruticulturaConflictError,
} from '../../../../services/fruticulturaService';
import { ApiError } from '../../../../services/apiClient';
import { QuadraPomarApi } from '../../../../types/fruticultura';

const QUADRA_EQUIPAMENTO: QuadraPomarApi = {
  id: 'sala-equipamento',
  codigo: 'EQ',
  nome: 'Sala de equipamento',
  uep: 'fruticultura',
  tipo: 'equipamento',
  tipoFruteira: 'equipamento',
  culturas: ['Infraestrutura'],
  origemXPx: 318,
  origemYPx: 4,
  colunas: 1,
  linhas: 1,
  passoXPx: 0,
  passoYPx: 0,
  larguraPx: 76,
  alturaPx: 64,
  rotacaoGraus: -5,
  ativo: true,
  versao: 1,
  plantas: [],
  responsaveis: [],
  podeEditar: true,
};

const QUADRA_BANANA: QuadraPomarApi = {
  id: 'banana',
  codigo: 'BA',
  nome: 'Banana',
  uep: 'fruticultura',
  tipo: 'fruteira',
  tipoFruteira: 'banana',
  culturas: ['Banana'],
  origemXPx: 461,
  origemYPx: 58,
  colunas: 17,
  linhas: 4,
  passoXPx: 24.7,
  passoYPx: 22.8,
  larguraPx: 24,
  alturaPx: 21,
  rotacaoGraus: -3,
  ativo: true,
  versao: 3,
  plantas: [],
  responsaveis: [],
  podeEditar: true,
};

describe('ConfiguracoesPomarLayoutPage - Editor de Layout Persistido via API', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruticultura',
        nome: 'Profª. Isabela França',
        email: 'isabela.franca.lima@belojardim.ifpe.edu.br',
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

  const renderComponent = (initialEntry = '/fruticultura/professor/configuracoes') =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <UepProvider>
          <ConfiguracoesPomarLayoutPage />
        </UepProvider>
      </MemoryRouter>
    );

  it('deve exibir estado de carregamento enquanto busca quadras na API', () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockReturnValue(new Promise(() => {}));

    renderComponent();

    expect(screen.getByText(/carregando layout do pomar/i)).toBeInTheDocument();
  });

  it('deve renderizar quadras da API, botão Recarregar do servidor e NÃO exibir Restaurar Padrão', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      QUADRA_EQUIPAMENTO,
      QUADRA_BANANA,
    ]);

    renderComponent();

    expect(await screen.findByText(/inspetor da quadra/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /nova quadra/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /recarregar do servidor/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /restaurar padrão/i })).not.toBeInTheDocument();
  });

  it('deve exibir estado vazio sem fallback para localStorage quando API retorna []', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);

    renderComponent();

    expect(await screen.findByText(/nenhuma quadra cadastrada no pomar/i)).toBeInTheDocument();
    expect(screen.queryByText(/banana/i)).not.toBeInTheDocument();
  });

  it('deve exibir estado 403 e permitir retry em erro de rede', async () => {
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockRejectedValueOnce(new ApiError('Somente professores de Fruticultura', 403))
      .mockResolvedValueOnce([QUADRA_BANANA]);

    renderComponent();

    expect(await screen.findByText(/acesso negado à configuração do pomar/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/inspetor da quadra/i)).toBeInTheDocument();
    });
  });

  it('deve criar nova quadra via API e tratar CODIGO_DUPLICADO', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([QUADRA_BANANA]);
    const criarSpy = vi
      .spyOn(fruticulturaService, 'criarQuadra')
      .mockRejectedValueOnce(
        new FruticulturaConflictError('Já existe um registro ativo com o código informado.', null, 'CODIGO_DUPLICADO')
      )
      .mockResolvedValueOnce({
        ...QUADRA_BANANA,
        id: 'q-acerola',
        codigo: 'AC1',
        nome: 'Acerola Norte',
        culturas: ['Acerola'],
        versao: 0,
      });

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    fireEvent.click(screen.getByRole('button', { name: /nova quadra/i }));
    fireEvent.change(screen.getByLabelText(/código/i), { target: { value: 'BA' } });
    fireEvent.change(screen.getByLabelText(/nome da quadra/i), { target: { value: 'Acerola Norte' } });
    fireEvent.change(screen.getByLabelText(/culturas plantadas/i), { target: { value: 'Acerola' } });
    fireEvent.click(screen.getByRole('button', { name: /cadastrar quadra/i }));

    expect(await screen.findByText(/já existe um registro ativo com o código informado/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/código/i), { target: { value: 'AC1' } });
    fireEvent.click(screen.getByRole('button', { name: /cadastrar quadra/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/quadra acerola norte cadastrada com sucesso/i)).toBeInTheDocument();
    });
  });

  it('deve enviar versao ao editar, aceitar passo=0 quando dimensão=1 e bloquear passo=0 quando dimensão>1', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      QUADRA_EQUIPAMENTO,
      QUADRA_BANANA,
    ]);
    const atualizarSpy = vi.spyOn(fruticulturaService, 'atualizarQuadra').mockResolvedValue({
      ...QUADRA_EQUIPAMENTO,
      nome: 'Sala Central',
      versao: 2,
    });

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    fireEvent.click(screen.getByRole('button', { name: /lista detalhada/i }));
    fireEvent.click(screen.getAllByTitle(/editar quadra/i)[0]);

    // Passo=0 com colunas=1 e linhas=1 deve ser aceito
    fireEvent.change(screen.getByLabelText(/nome da quadra/i), { target: { value: 'Sala Central' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => {
      expect(atualizarSpy).toHaveBeenCalledWith(
        'sala-equipamento',
        expect.objectContaining({
          nome: 'Sala Central',
          passoXPx: 0,
          passoYPx: 0,
          versao: 1,
        })
      );
    });

    // Agora tenta editar Banana (colunas=17) com passoX=0 -> bloqueado localmente antes do PUT
    fireEvent.click(screen.getAllByTitle(/editar quadra/i)[1]);
    fireEvent.change(screen.getByLabelText(/passo x/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(
      await screen.findByText(/passo x deve ser maior que zero quando houver mais de 1 coluna/i)
    ).toBeInTheDocument();
    expect(atualizarSpy).toHaveBeenCalledTimes(1);
  });

  it('deve tratar CONFLITO_VERSAO na edição e permitir recarregar dados do servidor', async () => {
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockResolvedValue([QUADRA_BANANA]);
    vi.spyOn(fruticulturaService, 'atualizarQuadra').mockRejectedValue(
      new FruticulturaConflictError(
        'O recurso foi alterado por outra sessão. Recarregue os dados.',
        null,
        'CONFLITO_VERSAO'
      )
    );

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    fireEvent.click(screen.getByRole('button', { name: /editar plantações & geometria/i }));
    fireEvent.change(screen.getByLabelText(/nome da quadra/i), { target: { value: 'Banana v2' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(
      await screen.findByText(/alterado por outra sessão/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /recarregar dados do servidor/i }));

    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('deve reverter a posição visual do drag se atualizarQuadra falhar e fazer clamp de coordenadas >= 0', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([QUADRA_BANANA]);
    const atualizarSpy = vi
      .spyOn(fruticulturaService, 'atualizarQuadra')
      .mockRejectedValueOnce(
        new FruticulturaConflictError(
          'A quadra foi alterada por outra sessão; recarregue os dados.',
          null,
          'CONFLITO_VERSAO'
        )
      );

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    const svg = screen.getByTestId('pomar-layout-svg');
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 905,
      height: 745,
      right: 905,
      bottom: 745,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const quadraEl = screen.getByTestId('quadra-svg-banana');
    fireEvent.mouseDown(quadraEl, { clientX: 470, clientY: 70 });
    // Arrasta para fora (negativo) -> deve fazer clamp para 0,0 no payload
    fireEvent.mouseMove(svg, { clientX: -50, clientY: -50 });
    fireEvent.mouseUp(svg);

    await waitFor(() => {
      expect(atualizarSpy).toHaveBeenCalledWith(
        'banana',
        expect.objectContaining({
          origemXPx: 0,
          origemYPx: 0,
          versao: 3,
        })
      );
    });

    // Posição visual deve ter sido revertida para (461, 58)
    await waitFor(() => {
      expect(screen.getByText('461, 58')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(/alterada por outra sessão/i);
    });
  });

  it('deve remover quadra via API e recarregar do servidor pelo botão superior', async () => {
    const listarSpy = vi
      .spyOn(fruticulturaService, 'listarQuadras')
      .mockResolvedValue([QUADRA_EQUIPAMENTO, QUADRA_BANANA]);
    const removerSpy = vi.spyOn(fruticulturaService, 'removerQuadra').mockResolvedValue(undefined);

    renderComponent();
    await screen.findByText(/inspetor da quadra/i);

    fireEvent.click(screen.getByRole('button', { name: /excluir quadra/i }));
    fireEvent.click(screen.getByRole('button', { name: /sim, excluir/i }));

    await waitFor(() => {
      expect(removerSpy).toHaveBeenCalledWith('sala-equipamento');
      expect(screen.getByText(/removida com sucesso/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /recarregar do servidor/i }));
    await waitFor(() => {
      expect(listarSpy).toHaveBeenCalledTimes(2);
    });
  });
});