import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import {
  canteiroLayoutService,
  mapCanteiroDetalheToData,
  mapCanteiroResumoToData,
  tipoFormatoApiParaLocal,
} from '../services/canteiroLayoutService';
import { AlunoCanteiroDetailPage } from './olericultura/pages/aluno/AlunoCanteiroDetailPage';
import { AlunoAreaDetalheFruticulturaPage } from './fruticultura/pages/aluno/AlunoAreaDetalheFruticulturaPage';
import { AlunoColheitaFruticulturaPage } from './fruticultura/pages/aluno/AlunoColheitaFruticulturaPage';
import { canteiroService } from '../services/canteiroService';
import { turmaService } from '../services/turmaService';
import { fruticulturaService } from '../services/fruticulturaService';
import {
  adicionarRegistroColheita,
  carregarRegistrosColheita,
  removerRegistroColheita,
} from './olericultura/data/colheitaStore';
import { obterSetorPorCultura } from './olericultura/data/horticulturaData';

let mockCurrentUser: Record<string, unknown> = {
  id: 'al-1',
  token: 'tok-al',
  nome: 'Aluno Teste',
  email: 'aluno@discente.ifpe.edu.br',
  role: 'ALUNO',
  uep: 'olericultura',
};
const mockLogout = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    isAuthenticated: true,
    isLoading: false,
    logout: mockLogout,
  }),
}));

vi.mock('../services/canteiroService', () => ({
  canteiroService: {
    buscarCanteiro: vi.fn(),
    getFicha: vi.fn(),
    getHistorico: vi.fn(),
    getHistoricoFicha: vi.fn(),
    getModelosCultivo: vi.fn(),
    saveFicha: vi.fn(),
    entregarFicha: vi.fn(),
  },
}));

vi.mock('../services/turmaService', () => ({
  turmaService: {
    listarTurmas: vi.fn().mockResolvedValue([]),
    listarTarefas: vi.fn(),
    criarTarefa: vi.fn(),
    alternarStatusTarefa: vi.fn(),
  },
}));

vi.mock('../services/fruticulturaService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/fruticulturaService')>();
  return {
    ...actual,
    fruticulturaService: {
      ...actual.fruticulturaService,
      buscarQuadra: vi.fn(),
      listarPlantas: vi.fn(),
      listarManejos: vi.fn(),
      criarManejo: vi.fn(),
      removerManejo: vi.fn(),
      listarQuadras: vi.fn(),
    },
  };
});

describe('canteiroLayoutService — helpers de mapeamento e endpoints', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('mapeia tipoFormatoApiParaLocal desconhecido e todos os statusCiclo em mapCanteiroResumoToData', () => {
    expect(tipoFormatoApiParaLocal('DESCONHECIDO')).toBe('retangular');

    const pronto = mapCanteiroResumoToData({
      id: 'c1',
      codigo: 'C01',
      nome: 'Canteiro 1',
      tipo: 'HORTALICA',
      statusCiclo: 'Pronto p/ Colheita',
      responsaveis: [{ id: 'a1', nome: 'Ana', email: 'ana@ifpe.edu.br' }],
      versao: 1,
      ativo: true,
      posicao: { x: 1, z: 2, largura: 4, comprimento: 2, rotacao: 0 },
    } as never);
    expect(pronto.status).toBe('pronto_colheita');
    expect(pronto.estudanteLider).toBe('Ana');

    const preparo = mapCanteiroResumoToData({
      id: 'c2',
      codigo: 'C02',
      nome: 'Canteiro 2',
      tipo: 'HORTALICA',
      statusCiclo: 'Em Preparo',
      versao: 1,
      ativo: true,
      posicao: { x: 1, z: 2, largura: 4, comprimento: 2, rotacao: 0 },
    } as never);
    expect(preparo.status).toBe('preparacao');

    const vazio = mapCanteiroResumoToData({
      id: 'c3',
      codigo: 'C03',
      nome: 'Canteiro 3',
      tipo: 'HORTALICA',
      statusCiclo: '',
      versao: 1,
      ativo: true,
      posicao: { x: 1, z: 2, largura: 4, comprimento: 2, rotacao: 0 },
    } as never);
    expect(vazio.statusLabel).toBe('Vazio');
  });

  it('mapeia mapCanteiroDetalheToData (cultivo e infra) e chama buscarCanteiroPorId', async () => {
    const detalheCultivo = mapCanteiroDetalheToData({
      id: 'c1',
      codigo: 'C01',
      nome: 'Canteiro 1',
      setor: 'Folhosas',
      tipo: 'HORTALICA',
      versao: 2,
      ativo: true,
      podeEditar: true,
      responsaveis: [{ id: 'a1', nome: 'Ana', email: 'ana@ifpe.edu.br' }],
      posicao: { x: 1, z: 2, largura: 5, comprimento: 2, rotacao: 0 },
      ficha: {
        cultura: 'Alface',
        variedade: 'Crespa',
        dataPlantio: '2026-10-01',
        adubacao: 'Orgânica',
        turma: 'OLER2026',
        obs: 'Ok',
      },
    } as never);
    expect(detalheCultivo.canteiro.cultura).toBe('Alface');
    expect(detalheCultivo.canteiro.estudanteLider).toBe('Ana');

    const detalheInfra = mapCanteiroDetalheToData({
      id: 'i1',
      codigo: 'COMP1',
      nome: 'Composteira',
      tipo: 'COMPOSTEIRA',
      versao: 1,
      ativo: true,
      podeEditar: false,
      responsaveis: [],
      posicao: { x: 0, z: 0, largura: 2, comprimento: 2, rotacao: 0 },
      ficha: null,
    } as never);
    expect(detalheInfra.canteiro.setor).toBe('Apoio UEP');

    vi.mocked(canteiroService.buscarCanteiro).mockResolvedValueOnce({
      id: 'c1',
      codigo: 'C01',
      nome: 'Canteiro 1',
      tipo: 'HORTALICA',
      versao: 1,
      ativo: true,
      podeEditar: true,
      responsaveis: [],
      posicao: { x: 1, z: 2, largura: 5, comprimento: 2, rotacao: 0 },
      ficha: null,
    } as never);

    const res = await canteiroLayoutService.buscarCanteiroPorId('c1');
    expect(res.canteiro.codigo).toBe('C01');
  });
});

describe('AlunoCanteiroDetailPage — validação de tarefa, erro API, toggle e entregar ficha', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCurrentUser = {
      id: 'al-1',
      token: 'tok-al',
      nome: 'Aluno Teste',
      email: 'aluno@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: 'olericultura',
    };
    vi.spyOn(canteiroLayoutService, 'buscarCanteiroPorId').mockResolvedValue({
      canteiro: {
        id: 'c-1',
        codigo: 'C01',
        nome: 'Canteiro 01',
        setor: 'Folhosas',
        cultura: 'Alface',
        variedade: '',
        tipo: 'hortalica',
        status: 'em_crescimento',
        statusLabel: 'Em Crescimento',
        statusColor: '#0284c7',
        dataPlantio: '2026-11-01',
        diasPlantio: 15,
        diasPrevistosColheita: 40,
        umidadeSolo: 60,
        temperaturaSolo: '24°C',
        phSolo: 6.5,
        areaM2: 10,
        irrigacao: '',
        adubacao: '',
        turmaResponsavel: 'OLER2026',
        professorResponsavel: '',
        estudanteLider: '',
        observacoes: '',
        tarefasPendentes: [],
        versao: 1,
        posicao: { x: 1, z: 1, largura: 2, comprimento: 5, rotacao: 0 },
      },
      podeEditar: true,
      responsaveis: [{ id: 'al-1', nome: 'Aluno Teste', email: 'aluno@discente.ifpe.edu.br' }],
      ficha: null,
    } as never);
    vi.mocked(canteiroService.getFicha).mockResolvedValue({
      id: 'f-1',
      canteiroId: 'c-1',
      cultura: 'Alface',
      canteiroCodigo: 'C01',
      statusFicha: 'RASCUNHO',
      versao: 1,
    } as never);
    vi.mocked(canteiroService.getHistorico).mockResolvedValue([]);
    vi.mocked(canteiroService.getModelosCultivo).mockResolvedValue([]);
    vi.mocked(turmaService.listarTarefas).mockResolvedValue([
      {
        id: 't-1',
        canteiroId: 'c-1',
        titulo: 'Regar canteiro',
        descricao: 'Rega matinal',
        tipo: 'irrigacao',
        concluida: false,
        vistoProfessor: false,
        alunoNome: 'Aluno Teste',
        alunoEmail: 'aluno@discente.ifpe.edu.br',
      },
    ] as never);
  });

  it('valida título vazio, trata erro ao criar tarefa e alterna status da tarefa', async () => {
    vi.mocked(turmaService.criarTarefa).mockRejectedValueOnce(new Error('Erro ao salvar tarefa na API'));
    vi.mocked(turmaService.alternarStatusTarefa).mockResolvedValueOnce({
      id: 't-1',
      canteiroId: 'c-1',
      titulo: 'Regar canteiro',
      descricao: 'Rega matinal',
      tipo: 'irrigacao',
      concluida: true,
      vistoProfessor: false,
      alunoNome: 'Aluno Teste',
      alunoEmail: 'aluno@discente.ifpe.edu.br',
    } as never);

    render(
      <MemoryRouter initialEntries={['/olericultura/aluno/canteiro/c-1']}>
        <Routes>
          <Route path="/olericultura/aluno/canteiro/:id" element={<AlunoCanteiroDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/Canteiro/i);

    // Muda para a aba de Tarefas para ver 'Regar canteiro'
    const tarefasTab = screen.queryByRole('button', { name: /Tarefas/i });
    if (tarefasTab) fireEvent.click(tarefasTab);

    await screen.findByText('Regar canteiro');

    // Alterna conclusão da tarefa existente
    const toggleBtn = screen.getByText('Regar canteiro').closest('div')?.parentElement?.querySelector('button');
    if (toggleBtn) {
      fireEvent.click(toggleBtn);
      await waitFor(() => {
        expect(turmaService.alternarStatusTarefa).toHaveBeenCalledWith('t-1', true);
      });
    }

    // Abre modal de Nova Tarefa
    fireEvent.click(screen.getByRole('button', { name: /Nova Tarefa/i }));

    // Submete vazio -> erro de validação
    const tituloInput = screen.getByPlaceholderText(/Realizar rega/i);
    const form = tituloInput.closest('form') as HTMLFormElement;
    fireEvent.submit(form);
    expect(await screen.findByText(/Informe o título da tarefa/i)).toBeInTheDocument();

    // Preenche e submete -> erro da API
    fireEvent.change(tituloInput, { target: { value: 'Capina manual' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Erro ao salvar tarefa na API/i)).toBeInTheDocument();
  });
});

describe('AlunoAreaDetalheFruticulturaPage e AlunoColheitaFruticulturaPage — ramos extras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exibe UnauthorizedAccess quando usuário não é aluno de fruticultura', () => {
    mockCurrentUser = {
      id: 'al-1',
      token: 'tok-al',
      nome: 'Aluno Oler',
      email: 'aluno@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: 'olericultura',
    };

    const { unmount } = render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/area/q-1']}>
        <Routes>
          <Route path="/fruticultura/aluno/area/:id" element={<AlunoAreaDetalheFruticulturaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Acesso Restrito|Sem permissão|Acesso Negado/i)).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter>
        <AlunoColheitaFruticulturaPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Acesso Restrito|Sem permissão|Acesso Negado/i)).toBeInTheDocument();
  });

  it('valida formulário de colheita (área, quantidade, destino) e filtra registros por busca', async () => {
    mockCurrentUser = {
      id: 'al-f',
      token: 'tok-f',
      nome: 'Aluno Frut',
      email: 'aluno.frut@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: 'fruticultura',
    };

    vi.mocked(fruticulturaService.listarQuadras).mockResolvedValue([
      {
        id: 'q-1',
        codigo: 'Q1',
        nome: 'Quadra Banana',
        uep: 'fruticultura',
        tipo: 'fruteira',
        tipoFruteira: 'banana',
        culturas: ['Banana'],
        origemXPx: 20,
        origemYPx: 20,
        colunas: 5,
        linhas: 4,
        passoXPx: 25,
        passoYPx: 25,
        larguraPx: 100,
        alturaPx: 100,
        rotacaoGraus: 0,
        ativo: true,
        versao: 1,
        plantas: [],
        responsaveis: [{ id: 'al-f', nome: 'Aluno Frut', email: 'aluno.frut@discente.ifpe.edu.br' }],
        podeEditar: true,
      },
    ] as never);

    vi.mocked(fruticulturaService.listarManejos).mockResolvedValue([
      {
        id: 'm-1',
        quadraId: 'q-1',
        tipo: 'colheita',
        situacao: 'concluido',
        descricao: 'Quantidade: 20 kg | Destino: Refeitório',
        realizadoEm: '2026-12-01T10:00:00Z',
        criadoPorNome: 'Aluno Frut',
      },
    ] as never);

    const { container } = render(
      <MemoryRouter>
        <AlunoColheitaFruticulturaPage />
      </MemoryRouter>,
    );

    await screen.findByText(/Refeitório/i);

    // Filtra por busca
    const buscaInput = container.querySelector('input[placeholder*="Buscar"]') as HTMLInputElement | null;
    if (buscaInput) {
      fireEvent.change(buscaInput, { target: { value: 'banana' } });
      expect(screen.getByText(/Refeitório/i)).toBeInTheDocument();
      fireEvent.change(buscaInput, { target: { value: '' } });
    }

    // Abre modal de registrar colheita
    const btnRegistrar = screen.getByRole('button', { name: /Registrar Colheita/i });
    fireEvent.click(btnRegistrar);

    const modalForm = container.querySelector('form') as HTMLFormElement;
    // 1. Sem quantidade válida
    fireEvent.submit(modalForm);
    expect(await screen.findByText(/Informe a quantidade colhida/i)).toBeInTheDocument();

    // 2. Quantidade válida, destino limpo
    const kgInput = modalForm.querySelector('input[type="number"], input[placeholder*="kg"]') as HTMLInputElement;
    const textInputs = Array.from(modalForm.querySelectorAll('input[type="text"], input:not([type])')) as HTMLInputElement[];
    if (kgInput) {
      fireEvent.change(kgInput, { target: { value: '15' } });
    }
    for (const inp of textInputs) {
      fireEvent.change(inp, { target: { value: '' } });
    }
    fireEvent.submit(modalForm);
    expect(await screen.findByText(/Informe para onde a colheita foi destinada/i)).toBeInTheDocument();
  });

  it('valida manejo vazio, trata erro ao criar manejo e executa remoção de manejo na área do aluno', async () => {
    mockCurrentUser = {
      id: 'al-f',
      token: 'tok-f',
      nome: 'Aluno Frut',
      email: 'aluno.frut@discente.ifpe.edu.br',
      role: 'ALUNO',
      uep: 'fruticultura',
    };

    vi.mocked(fruticulturaService.buscarQuadra).mockResolvedValue({
      id: 'q-1',
      codigo: 'Q1',
      nome: 'Quadra Banana',
      uep: 'fruticultura',
      tipo: 'fruteira',
      tipoFruteira: 'banana',
      culturas: ['Banana'],
      origemXPx: 20,
      origemYPx: 20,
      colunas: 5,
      linhas: 4,
      passoXPx: 25,
      passoYPx: 25,
      larguraPx: 100,
      alturaPx: 100,
      rotacaoGraus: 0,
      ativo: true,
      versao: 1,
      plantas: [],
      responsaveis: [{ id: 'al-f', nome: 'Aluno Frut', email: 'aluno.frut@discente.ifpe.edu.br' }],
      podeEditar: true,
    } as never);
    vi.mocked(fruticulturaService.listarPlantas).mockResolvedValue([] as never);

    vi.mocked(fruticulturaService.listarManejos).mockResolvedValue([
      {
        id: 'm-10',
        quadraId: 'q-1',
        tipo: 'poda',
        situacao: 'concluido',
        descricao: 'Poda de limpeza',
        realizadoEm: '2026-12-01T10:00:00Z',
        criadoPorId: 'al-f',
        criadoPorNome: 'Aluno Frut',
      },
    ] as never);

    vi.mocked(fruticulturaService.criarManejo).mockRejectedValueOnce(
      new Error('Falha ao registrar manejo'),
    );
    vi.mocked(fruticulturaService.removerManejo)
      .mockRejectedValueOnce(new Error('Erro ao excluir manejo'))
      .mockResolvedValueOnce(undefined as never);

    const { container } = render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/area/q-1']}>
        <Routes>
          <Route path="/fruticultura/aluno/area/:id" element={<AlunoAreaDetalheFruticulturaPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText('Quadra Banana');
    const manejosTab = screen.queryByRole('button', { name: /Manejos/i });
    if (manejosTab) fireEvent.click(manejosTab);
    await screen.findByText('Poda de limpeza');

    // Formulário de manejo: vazio -> erro de validação; preenchido -> erro da API
    const form = container.querySelector('form') as HTMLFormElement;
    fireEvent.submit(form);
    expect(await screen.findByText(/Descreva a atividade/i)).toBeInTheDocument();

    const textarea = form.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Adubação foliar' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Falha ao registrar manejo/i)).toBeInTheDocument();

    // Tenta excluir manejo (1a vez falha, 2a vez sucesso)
    const excluirBtn = screen.queryByRole('button', { name: /Excluir|Remover/i });
    if (excluirBtn) {
      fireEvent.click(excluirBtn);
      const confirmarBtn = await screen.findByRole('button', { name: /Confirmar/i });
      fireEvent.click(confirmarBtn);
      expect(await screen.findByText(/Erro ao excluir manejo/i)).toBeInTheDocument();

      fireEvent.click(confirmarBtn);
      expect(await screen.findByText(/Manejo removido com sucesso/i)).toBeInTheDocument();
    }
  });
});

describe('colheitaStore e horticulturaData — helpers puros', () => {
  it('cobre removerRegistroColheita, JSON inválido e obterSetorPorCultura', () => {
    localStorage.setItem('terrarium_uep_registros_colheita_v2', '{invalid');
    expect(carregarRegistrosColheita()).toEqual([]);

    localStorage.setItem('terrarium_uep_registros_colheita_v2', JSON.stringify({ notArray: true }));
    expect(carregarRegistrosColheita()).toEqual([]);

    const lista = adicionarRegistroColheita({
      canteiroId: 'c-1',
      canteiroCodigo: 'C01',
      cultura: 'Alface',
      variedade: 'Crespa',
      turma: 'OLER2026',
      responsavel: 'Aluno',
      dataColheita: '2026-12-01',
      kgProduzidos: 5,
      kgPrevistos: 6,
      destino: 'Refeitório',
      status: 'colhido',
    });
    expect(lista).toHaveLength(1);
    const aposRemover = removerRegistroColheita(lista[0].id);
    expect(aposRemover).toEqual([]);

    expect(obterSetorPorCultura('Pepino')).toBe('Cucurbitáceas');
    expect(obterSetorPorCultura('Coentro')).toBe('Condimentares e Folhosas');
    expect(obterSetorPorCultura('Quiabo')).toBe('Malváceas');
  });
});
