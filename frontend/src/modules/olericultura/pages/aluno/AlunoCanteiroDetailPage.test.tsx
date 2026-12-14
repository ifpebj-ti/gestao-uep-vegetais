import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AlunoCanteiroDetailPage } from './AlunoCanteiroDetailPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import { canteiroService, FichaCampoApi } from '../../../../services/canteiroService';
import {
  canteiroLayoutService,
  type CanteiroDetalheCarregado,
} from '../../../../services/canteiroLayoutService';
import { turmaService } from '../../../../services/turmaService';

const fichaApi = (overrides: Partial<FichaCampoApi> = {}): FichaCampoApi => ({
  canteiroId: 'c-01',
  grupo: 'Grupo API',
  turma: 'Turma API',
  canteiroCodigo: 'API-01',
  cultura: 'Cultura API',
  variedade: 'Variedade API',
  dataPlantio: '2026-10-10',
  espacamento: '0,2 m x 0,1 m',
  plantasPorCanteiro: '50 plantas',
  previsaoColheita: '10/12/2026',
  adubacao: 'Adubação API',
  controlePragas: 'Controle API',
  limpaCapina: 'Capina API',
  obs: 'Observação API',
  statusEntrega: 'pendente',
  dataEntrega: '2026-10-11',
  vistoAssinado: true,
  dataVisto: '2026-10-12',
  parecer: 'Parecer API',
  updatedAt: '2026-10-12T12:00:00Z',
  updatedBy: 'professor@ifpe.edu.br',
  persistida: true,
  modeloCultivoId: 'modelo-api',
  areaCanteiroM2: 8.5,
  plantasPorCanteiroValor: 50,
  previsaoKg: {
    modeloCultivoId: 'modelo-api',
    modeloCultivoNome: 'Cultura API',
    areaCanteiroM2: 8.5,
    plantasEstimadas: 50,
    previsaoKg: 4.25,
    fatorAproveitamento: 0.8,
    unidadeProducao: 'KG',
    espacamentoLinhasM: 0.2,
    espacamentoPlantasM: 0.1,
    produtividadeKgPorPlanta: 0.1,
    pesoMedioKgPorUnidade: null,
    pesoMedioKgPorPlanta: 0.1,
    calculadaEm: '2026-10-12T12:00:00Z',
    aviso: null,
  },
  ...overrides,
});

const detalheAlunoMock = (id = 'c-01', podeEditar = true): CanteiroDetalheCarregado => ({
  canteiro: {
    id,
    codigo: id === 'c-19' ? 'C19' : 'C01',
    nome: id === 'c-19' ? 'Canteiro 19' : 'Canteiro 01',
    setor: 'Hortaliças Folhosas',
    tipo: 'hortalica',
    cultura: 'Alface Crespa',
    variedade: '',
    status: 'em_crescimento',
    statusLabel: 'Em Crescimento',
    statusColor: '#0284c7',
    dataPlantio: '2026-10-10',
    diasPlantio: 15,
    diasPrevistosColheita: 40,
    umidadeSolo: 0,
    temperaturaSolo: '—',
    phSolo: 0,
    areaM2: 8.32,
    irrigacao: '',
    adubacao: '',
    turmaResponsavel: 'Turma API',
    professorResponsavel: '',
    estudanteLider: podeEditar ? 'Estudante IFPE' : '',
    observacoes: '',
    tarefasPendentes: [],
    versao: 0,
    podeEditar,
    posicao: { x: 5, z: -16.5, largura: 5.2, comprimento: 1.6, rotacao: 0 },
  },
  ficha: podeEditar ? fichaApi({ canteiroId: id }) : null,
  responsaveis: podeEditar
    ? [{ id: 'aluno-1', nome: 'Estudante IFPE', email: 'aluno@discente.ifpe.edu.br' }]
    : [],
  podeEditar,
});

describe('AlunoCanteiroDetailPage - Detalhes e Ficha Simplificada do Estudante', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(canteiroLayoutService, 'buscarCanteiroPorId').mockImplementation(async (id) => {
      if (id === 'canteiro-inexistente') {
        throw new ApiError('Canteiro não encontrado', 404, { codigo: 'RECURSO_NAO_ENCONTRADO' });
      }
      return detalheAlunoMock(id, true);
    });
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getFicha').mockResolvedValue(fichaApi());
    vi.spyOn(canteiroService, 'getHistorico').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'saveFicha').mockImplementation(async (_id, ficha) => fichaApi(ficha));

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Estudante IFPE',
        email: 'aluno@discente.ifpe.edu.br',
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
  });

  const renderComponent = (canteiroId = 'c-01') =>
    render(
      <MemoryRouter initialEntries={[`/olericultura/aluno/canteiro/${canteiroId}`]}>
        <Routes>
          <Route path="/olericultura/aluno/canteiro/:id" element={<AlunoCanteiroDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

  it('deve renderizar as métricas do canteiro, abas e tarefas pendentes', async () => {
    renderComponent();

    expect((await screen.findAllByText(/canteiro c01/i))[0]).toBeInTheDocument();
    expect(screen.getByText(/dias de plantio/i)).toBeInTheDocument();
    expect(screen.getByText(/setor \/ área/i)).toBeInTheDocument();
    expect(screen.queryByText(/umidade do solo/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /adicionar tarefa/i })).toBeInTheDocument();
  });

  it('não carrega nem permite editar a ficha em uma rota de canteiro inexistente (404)', async () => {
    renderComponent('canteiro-inexistente');

    expect(await screen.findByRole('alert')).toHaveTextContent('Canteiro não encontrado');
    expect(screen.queryByLabelText('Cultura')).not.toBeInTheDocument();
    expect(canteiroService.getFicha).not.toHaveBeenCalled();
    expect(canteiroService.getHistorico).not.toHaveBeenCalled();
    expect(canteiroService.getModelosCultivo).not.toHaveBeenCalled();
    expect(canteiroService.saveFicha).not.toHaveBeenCalled();
  });

  it('exibe modo somente leitura sem consultar ficha privada quando aluno não está vinculado ao canteiro', async () => {
    vi.mocked(canteiroLayoutService.buscarCanteiroPorId).mockResolvedValueOnce(
      detalheAlunoMock('c-02', false),
    );

    renderComponent('c-02');

    expect(await screen.findByRole('alert')).toHaveTextContent(/modo somente leitura/i);
    expect(canteiroService.getFicha).not.toHaveBeenCalled();
    expect(canteiroService.getHistorico).not.toHaveBeenCalled();
  });

  it('deve permitir abrir o modal de nova tarefa e cadastrar uma atividade prática', async () => {
    const tarefaCriada = {
      id: 'tar-api-1',
      canteiroId: 'c-01',
      turmaId: 'turma-1',
      alunoEmail: 'aluno@discente.ifpe.edu.br',
      alunoNome: 'Estudante IFPE',
      titulo: 'Aplicação de calda bordalesa',
      descricao: null,
      tipo: 'tratos' as const,
      dataLimite: null,
      concluida: false,
      concluidaEm: null,
      vistoProfessor: false,
      vistoPor: null,
      criadaEm: '2026-12-14T18:00:00Z',
    };
    const listarSpy = vi.spyOn(turmaService, 'listarTarefas')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([tarefaCriada]);
    const criarSpy = vi.spyOn(turmaService, 'criarTarefa').mockResolvedValueOnce(tarefaCriada);

    renderComponent();
    await screen.findAllByText(/canteiro c01/i);

    fireEvent.click(screen.getByRole('button', { name: /minhas tarefas práticas/i }));
    fireEvent.click(screen.getByRole('button', { name: /adicionar tarefa/i }));

    expect(screen.getByRole('heading', { name: /planejar nova tarefa/i })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/ex: realizar rega e desbaste manual/i), {
      target: { value: 'Aplicação de calda bordalesa' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar tarefa/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledWith(expect.objectContaining({
        canteiroId: 'c-01',
        titulo: 'Aplicação de calda bordalesa',
      }));
      expect(screen.getByText('Aplicação de calda bordalesa')).toBeInTheDocument();
    });
    expect(listarSpy).toHaveBeenCalledTimes(2);
  });

  it('deve alternar para a aba Linha do Tempo & Histórico e exibir registros de manejo', async () => {
    renderComponent();
    await screen.findAllByText(/canteiro c01/i);

    fireEvent.click(screen.getByRole('button', { name: /linha do tempo & histórico/i }));

    expect(screen.getByText(/diário de campo e linha do tempo/i)).toBeInTheDocument();
  });

  it('carrega e mostra alterações compartilhadas da ficha na linha do tempo', async () => {
    vi.mocked(canteiroService.getHistorico).mockResolvedValue([{
      id: 'evento-1',
      dataHora: '2026-11-11T12:00:00Z',
      autorNome: 'Maria Silva',
      autorPapel: 'ALUNO',
      alteracoes: [{ campo: 'cultura', valorAnterior: 'Alface', valorNovo: 'Batata' }],
    }]);
    renderComponent();

    await waitFor(() => expect(canteiroService.getHistorico).toHaveBeenCalledWith('c-01'));
    fireEvent.click(screen.getByRole('button', { name: /linha do tempo & histórico/i }));

    expect(await screen.findByText('Maria Silva')).toBeInTheDocument();
    expect(screen.getByText('(Aluno)')).toBeInTheDocument();
    expect(screen.getByText('Alface')).toBeInTheDocument();
    expect(screen.getByText('Batata')).toBeInTheDocument();
  });

  it('sinaliza falha ao carregar o histórico da ficha na API', async () => {
    vi.mocked(canteiroService.getHistorico).mockRejectedValue(new Error('Servidor indisponível'));
    renderComponent();
    await screen.findAllByText(/canteiro c01/i);
    fireEvent.click(screen.getByRole('button', { name: /linha do tempo & histórico/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível carregar as alterações da ficha/i);
  });

  it('deve exibir a aba de Ficha de Campo de Olericultura e carregar dados do servidor', async () => {
    renderComponent();

    expect(await screen.findByRole('button', { name: /ficha de campo \(olericultura\)/i })).toBeInTheDocument();
    expect(await screen.findByText(/ficha de campo oficial do canteiro/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Grupo API')).toBeInTheDocument();
    expect(screen.getByDisplayValue('10/12/2026')).toBeInTheDocument();
    expect(screen.getByLabelText(/status da ficha/i)).toHaveTextContent('Pendente');
    expect(canteiroService.getFicha).toHaveBeenCalledWith('c-01');
  });

  it('não exibe valores de demonstração enquanto carrega a ficha remota', async () => {
    let resolver!: (ficha: FichaCampoApi) => void;
    vi.mocked(canteiroService.getFicha).mockReturnValue(new Promise((resolve) => { resolver = resolve; }));

    renderComponent();

    expect(await screen.findByText(/carregando ficha de campo do servidor/i)).toBeInTheDocument();
    expect(screen.queryByText(/ficha de campo oficial do canteiro/i)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue(/alface/i)).not.toBeInTheDocument();

    resolver(fichaApi());
    expect(await screen.findByDisplayValue('Cultura API')).toBeInTheDocument();
  });

  it('mostra falha no carregamento sem representar uma ficha local como carregada', async () => {
    vi.mocked(canteiroService.getFicha).mockRejectedValue(new Error('Servidor indisponível'));

    renderComponent();

    expect(await screen.findByRole('alert')).toHaveTextContent('Servidor indisponível');
    expect(screen.queryByText(/ficha de campo oficial do canteiro/i)).not.toBeInTheDocument();
  });

  it('salva na API, mantém os edits em caso de erro e só atualiza a ficha após sucesso', async () => {
    renderComponent();
    const cultura = await screen.findByLabelText('Cultura');
    await waitFor(() => expect(cultura).toHaveValue('Cultura API'));
    fireEvent.change(cultura, { target: { value: 'Cultura editada' } });

    vi.mocked(canteiroService.saveFicha).mockRejectedValueOnce(new Error('Falha no servidor'));
    fireEvent.click(screen.getByRole('button', { name: /salvar ficha/i }));

    expect(await screen.findByText('Falha no servidor')).toBeInTheDocument();
    expect(screen.getByLabelText('Cultura')).toHaveValue('Cultura editada');
    expect(screen.queryByText(/ficha salva no servidor com sucesso/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Cultura'), { target: { value: 'Cultura editada ' } });
    vi.mocked(canteiroService.saveFicha).mockResolvedValueOnce(fichaApi({ cultura: 'Cultura editada' }));
    fireEvent.click(screen.getByRole('button', { name: /salvar ficha/i }));

    await waitFor(() => expect(screen.getByLabelText('Cultura')).toHaveValue('Cultura editada'));
    await waitFor(() => expect(canteiroService.getHistorico).toHaveBeenCalledTimes(2));
    expect(canteiroService.saveFicha).toHaveBeenCalledWith('c-01', expect.objectContaining({
      cultura: 'Cultura editada',
      turma: 'Turma API',
      modeloCultivoId: 'modelo-api',
      areaCanteiroM2: 8.5,
      previsaoKg: fichaApi().previsaoKg,
      statusEntrega: 'pendente',
    }));
    expect(localStorage.getItem('terrarium_ficha_c-01')).toBeNull();
  });

  it('deve carregar e exibir os modelos agronômicos para o aluno', async () => {
    vi.mocked(canteiroService.getModelosCultivo).mockResolvedValue([
      {
        id: 'modelo-cenoura',
        versao: 0,
        cultura: 'Cenoura Baby',
        variedade: 'Daucus carota subsp. sativus',
        espacamentoLinhasM: 0.2,
        espacamentoPlantasM: 0.1,
        produtividadeKgPorPlanta: 0.1,
        pesoMedioKgPorUnidade: null,
        pesoMedioKgPorPlanta: 0.1,
        unidadeProducao: 'KG',
        fatorAproveitamento: 0.7,
        ativo: true,
      },
    ]);

    renderComponent('c-19');

    expect(await screen.findByRole('option', { name: /cenoura baby - Daucus carota/i }))
      .toBeInTheDocument();
    expect(canteiroService.getModelosCultivo).toHaveBeenCalledOnce();
  });
});
