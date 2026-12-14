import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ConfiguracoesLayoutPage } from './ConfiguracoesLayoutPage';
import { CanteiroDetailPage } from './CanteiroDetailPage';
import { FichaCampoOlericultura } from '../../components/FichaCampoOlericultura';
import { canteiroLayoutService } from '../../../../services/canteiroLayoutService';
import { canteiroService } from '../../../../services/canteiroService';
import { turmaService } from '../../../../services/turmaService';
import { ApiError } from '../../../../services/apiClient';
import { CanteiroData } from '../../data/horticulturaData';

const mockAuthUser = {
  id: 'prof-1',
  token: 'tok-prof',
  nome: 'Prof Olericultura',
  email: 'prof@ifpe.edu.br',
  role: 'PROFESSOR',
  uep: 'olericultura',
};
const mockLogout = vi.fn();

vi.mock('../../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthUser,
    isAuthenticated: true,
    isLoading: false,
    logout: mockLogout,
  }),
}));

vi.mock('../../../../services/canteiroLayoutService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../services/canteiroLayoutService')>();
  return {
    ...actual,
    canteiroLayoutService: {
      ...actual.canteiroLayoutService,
      listarCanteiros: vi.fn(),
      obterDimensoesTerreno: vi.fn(),
      buscarCanteiroPorId: vi.fn(),
      criarCanteiro: vi.fn(),
      atualizarCanteiro: vi.fn(),
      excluirCanteiro: vi.fn(),
      atualizarTerreno: vi.fn(),
    },
  };
});

vi.mock('../../../../services/canteiroService', () => ({
  canteiroService: {
    getById: vi.fn(),
    getFicha: vi.fn(),
    getHistorico: vi.fn().mockResolvedValue([]),
    getHistoricoFicha: vi.fn(),
    getModelosCultivo: vi.fn(),
    getResponsaveis: vi.fn(),
    getAlunos: vi.fn(),
    saveFicha: vi.fn(),
    saveResponsaveis: vi.fn(),
    updateModeloCultivo: vi.fn(),
  },
}));

vi.mock('../../../../services/turmaService', () => ({
  turmaService: {
    listarTarefas: vi.fn(),
    registrarVistoProfessor: vi.fn(),
  },
}));

vi.mock('../../components/CronogramaSemanal', () => ({
  CronogramaSemanal: () => <div>Cronograma Mock</div>,
}));

const canteiroBase: CanteiroData = {
  id: 'c-1',
  codigo: 'C01',
  nome: 'Canteiro 01',
  setor: 'Hortaliças Folhosas',
  cultura: 'Alface',
  variedade: '',
  tipo: 'hortalica',
  status: 'em_crescimento',
  statusLabel: 'Em Crescimento',
  statusColor: '#0284c7',
  dataPlantio: '2026-11-01',
  diasPlantio: 15,
  diasPrevistosColheita: 40,
  umidadeSolo: 65,
  temperaturaSolo: '24°C',
  phSolo: 6.5,
  areaM2: 10,
  irrigacao: '',
  adubacao: '',
  turmaResponsavel: 'Agronomia',
  professorResponsavel: '',
  estudanteLider: '',
  observacoes: '',
  tarefasPendentes: [],
  versao: 1,
  posicao: { x: 4, z: 4, largura: 2, comprimento: 5, rotacao: 0 },
};

const infraBase: CanteiroData = {
  ...canteiroBase,
  id: 'inf-1',
  codigo: 'COMP1',
  nome: 'Composteira',
  tipo: 'composteira',
  posicao: { x: 12, z: 10, largura: 2, comprimento: 2, rotacao: 0 },
};

const terrenoBase = {
  id: 't-1',
  uep: 'OLERICULTURA' as const,
  nomeArea: 'UEP Olericultura',
  origemX: 0,
  origemZ: 0,
  largura: 32,
  comprimento: 60,
  areaTotalM2: 1920,
  versao: 1,
};

const modeloBase = {
  id: 'mod-1',
  cultura: 'Alface',
  variedade: 'Crespa',
  cicloDias: 45,
  espacamentoLinhasM: 0.25,
  espacamentoPlantasM: 0.25,
  pesoMedioKgPorPlanta: 0.3,
  fatorAproveitamento: 0.85,
  versao: 1,
  produtividadeKgPorPlanta: 0.3,
  pesoMedioKgPorUnidade: 0.3,
  unidadeProducao: 'KG' as const,
  ativo: true,
};

describe('ConfiguracoesLayoutPage — drag, erros de mutação e 403', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(canteiroLayoutService.listarCanteiros).mockResolvedValue([canteiroBase, infraBase]);
    vi.mocked(canteiroLayoutService.obterDimensoesTerreno).mockResolvedValue(terrenoBase as never);
  });

  it('arrasta canteiro com fallback getBoundingClientRect, com getScreenCTM e ignora drag em infraestrutura', async () => {
    const { container } = render(
      <MemoryRouter>
        <ConfiguracoesLayoutPage />
      </MemoryRouter>,
    );

    await screen.findAllByText('C01');

    const svg = Array.from(container.querySelectorAll('svg')).find((s) =>
      s.querySelector('text'),
    ) as SVGSVGElement;
    expect(svg).toBeTruthy();

    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 360,
      height: 660,
      right: 360,
      bottom: 660,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const c01Text = Array.from(svg.querySelectorAll('text')).find((t) => t.textContent === 'C01');
    const c01Group = c01Text?.closest('g') as SVGGElement;
    expect(c01Group).toBeTruthy();

    // Drag sem getScreenCTM (usa fallback getBoundingClientRect)
    fireEvent.pointerDown(c01Group, { clientX: 50, clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 120, clientY: 140, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 120, clientY: 140, pointerId: 1 });

    // beforeunload listener ativo com alterações pendentes
    const evt = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(evt);
    expect(evt.defaultPrevented).toBe(true);

    // Drag com getScreenCTM e createSVGPoint mockados
    (svg as unknown as Record<string, unknown>).getScreenCTM = () => ({
      inverse: () => ({}),
    });
    (svg as unknown as Record<string, unknown>).createSVGPoint = () => ({
      x: 0,
      y: 0,
      matrixTransform: () => ({ x: 8.2, y: 12.4 }),
    });

    fireEvent.pointerDown(c01Group, { clientX: 80, clientY: 80, pointerId: 2 });
    fireEvent.pointerMove(svg, { clientX: 90, clientY: 95, pointerId: 2 });
    fireEvent.pointerUp(svg, { clientX: 90, clientY: 95, pointerId: 2 });

    // PointerDown em infraestrutura apenas seleciona, sem arrastar
    const compText = Array.from(svg.querySelectorAll('text')).find((t) => t.textContent === 'COMP1');
    const compGroup = compText?.closest('g') as SVGGElement;
    fireEvent.pointerDown(compGroup, { clientX: 20, clientY: 20, pointerId: 3 });

    expect(await screen.findByText('Composteira')).toBeInTheDocument();
  });

  it('exibe tela de acesso bloqueado quando carregarDoServidor retorna 403', async () => {
    vi.mocked(canteiroLayoutService.listarCanteiros).mockRejectedValueOnce(
      new ApiError('Sem permissão na UEP', 403),
    );

    render(
      <MemoryRouter>
        <ConfiguracoesLayoutPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Sem permissão na UEP/i)).toBeInTheDocument();
  });

  it.each([
    ['403', new ApiError('Bloqueado ao salvar', 403), /Bloqueado ao salvar/i],
    ['409 codigo duplicado', new ApiError('Código C01 duplicado', 409, 'DUPLICADO'), /Código C01 duplicado/i],
    ['404', new ApiError('Não existe', 404), /não existe mais ou já foi desativado/i],
    ['erro generico', new Error('Falha de rede no save'), /Falha de rede no save/i],
  ])('trata erro de mutação %s ao salvar alterações', async (_label, err, expectedRegex) => {
    vi.mocked(canteiroLayoutService.atualizarCanteiro).mockRejectedValueOnce(err);

    render(
      <MemoryRouter>
        <ConfiguracoesLayoutPage />
      </MemoryRouter>,
    );

    await screen.findAllByText('C01');

    // Gira 90 graus para gerar alteração pendente
    fireEvent.click(screen.getByRole('button', { name: /Girar 90°/i }));

    // Clica em Salvar
    const salvarBtn = screen.getByRole('button', { name: /Salvar/i });
    fireEvent.click(salvarBtn);

    expect(await screen.findByText(expectedRegex)).toBeInTheDocument();
  });
});

describe('FichaCampoOlericultura — edição de modelo e área', () => {
  it('recalcula plantas ao editar área e parâmetros do modelo, e trata sucesso e erro ao salvar modelo', async () => {
    const onSalvarModelo = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Erro ao atualizar parâmetros'));

    render(
      <FichaCampoOlericultura
        canteiro={canteiroBase}
        perfil="professor"
        podeEditar={true}
        modelosCultivo={[modeloBase]}
        fichaInicial={{
          modeloCultivoId: 'mod-1',
          areaCanteiroM2: 10,
          cultura: 'Alface',
          canteiroCodigo: 'C01',
        } as never}
        onSalvar={vi.fn().mockResolvedValue(undefined)}
        onSalvarModelo={onSalvarModelo}
      />,
    );

    const areaInput = screen.getByLabelText(/Área \(m²\)/i);
    fireEvent.change(areaInput, { target: { value: '12' } });
    fireEvent.change(areaInput, { target: { value: '' } });
    fireEvent.change(areaInput, { target: { value: '15' } });

    const linhasInput = screen.getByLabelText(/Linhas \(m\)/i);
    fireEvent.change(linhasInput, { target: { value: '0.3' } });

    const plantasInput = screen.getByLabelText(/Plantas \(m\)/i);
    fireEvent.change(plantasInput, { target: { value: '0.2' } });

    const pesoInput = screen.getByLabelText(/Média kg por planta/i);
    fireEvent.change(pesoInput, { target: { value: '0.35' } });

    const fatorInput = screen.getByLabelText(/Fator de aproveitamento/i);
    fireEvent.change(fatorInput, { target: { value: '0.9' } });

    const salvarModeloBtn = screen.getByRole('button', { name: /Salvar parâmetros/i });
    fireEvent.click(salvarModeloBtn);

    expect(await screen.findByText(/Parâmetros agronômicos atualizados com sucesso/i)).toBeInTheDocument();
    expect(onSalvarModelo).toHaveBeenCalledTimes(1);

    // Segunda chamada falha
    fireEvent.click(salvarModeloBtn);
    expect(await screen.findByText(/Erro ao atualizar parâmetros/i)).toBeInTheDocument();
  });
});

describe('CanteiroDetailPage (Professor) — salvarEquipe e salvarModelo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(canteiroLayoutService.buscarCanteiroPorId).mockResolvedValue({
      canteiro: canteiroBase,
      podeEditar: true,
      responsaveis: [{ id: 'al-1', nome: 'Ana Aluna', email: 'ana@ifpe.edu.br' }],
      ficha: null,
    } as never);
    vi.mocked(canteiroService.getFicha).mockResolvedValue({
      id: 'f-1',
      canteiroId: 'c-1',
      modeloCultivoId: 'mod-1',
      areaCanteiroM2: 10,
      cultura: 'Alface',
      canteiroCodigo: 'C01',
      versao: 1,
    } as never);
    vi.mocked(canteiroService.getModelosCultivo).mockResolvedValue([modeloBase]);
    vi.mocked(canteiroService.getResponsaveis).mockResolvedValue({
      responsaveis: [{ id: 'al-1', nome: 'Ana Aluna', email: 'ana@ifpe.edu.br' }],
      versao: 1,
    });
    vi.mocked(canteiroService.getAlunos).mockResolvedValue([
      { id: 'al-1', nome: 'Ana Aluna', email: 'ana@ifpe.edu.br' },
      { id: 'al-2', nome: 'Bruno Aluno', email: 'bruno@ifpe.edu.br' },
    ]);
    vi.mocked(turmaService.listarTarefas).mockResolvedValue([]);
  });

  it('salva equipe com sucesso, trata erro e confirma remoção total', async () => {
    vi.mocked(canteiroService.saveResponsaveis)
      .mockResolvedValueOnce({
        responsaveis: [
          { id: 'al-1', nome: 'Ana Aluna', email: 'ana@ifpe.edu.br' },
          { id: 'al-2', nome: 'Bruno Aluno', email: 'bruno@ifpe.edu.br' },
        ],
        versao: 2,
      })
      .mockRejectedValueOnce(new Error('Erro ao salvar equipe'))
      .mockResolvedValueOnce({ responsaveis: [], versao: 3 });

    vi.mocked(canteiroService.updateModeloCultivo).mockResolvedValueOnce({
      ...modeloBase,
      pesoMedioKgPorPlanta: 0.4,
    });

    render(
      <MemoryRouter initialEntries={['/olericultura/canteiro/c-1']}>
        <Routes>
          <Route path="/olericultura/canteiro/:id" element={<CanteiroDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/Equipe responsável pelo canteiro/i);

    // Seleciona segundo aluno e salva com sucesso
    const brunoCheckbox = screen.getByLabelText(/Bruno Aluno/i);
    fireEvent.click(brunoCheckbox);
    fireEvent.click(screen.getByRole('button', { name: /Salvar equipe/i }));

    expect(await screen.findByText(/Equipe responsável salva com sucesso/i)).toBeInTheDocument();

    // Tenta salvar novamente e recebe erro
    fireEvent.click(screen.getByRole('button', { name: /Salvar equipe/i }));
    expect(await screen.findByText(/Erro ao salvar equipe/i)).toBeInTheDocument();

    // Desmarca ambos para remoção total: primeiro cancela confirm, depois confirma
    fireEvent.click(screen.getByLabelText(/Ana Aluna/i));
    fireEvent.click(screen.getByLabelText(/Bruno Aluno/i));

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: /Salvar equipe/i }));
    expect(confirmSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Salvar equipe/i }));
    await waitFor(() => {
      expect(canteiroService.saveResponsaveis).toHaveBeenLastCalledWith('c-1', [], 2, true);
    });
    confirmSpy.mockRestore();

    // Testa salvarModelo integrado na página
    fireEvent.click(screen.getByRole('button', { name: /Salvar parâmetros/i }));
    await waitFor(() => {
      expect(canteiroService.updateModeloCultivo).toHaveBeenCalled();
    });
  });
});
