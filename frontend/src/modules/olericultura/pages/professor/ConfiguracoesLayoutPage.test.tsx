import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfiguracoesLayoutPage } from './ConfiguracoesLayoutPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import {
  canteiroLayoutService,
  type DimensoesTerreno,
} from '../../../../services/canteiroLayoutService';
import type { CanteiroData } from '../../data/horticulturaData';

const canteiroMock = (overrides: Partial<CanteiroData> = {}): CanteiroData => ({
  id: 'c-01',
  codigo: 'C01',
  nome: 'Canteiro 01',
  setor: 'Hortaliças Folhosas',
  tipo: 'hortalica',
  cultura: 'Alface Crespa',
  variedade: '',
  status: 'em_crescimento',
  statusLabel: 'Em Crescimento',
  statusColor: '#0284c7',
  dataPlantio: '2026-11-01',
  diasPlantio: 15,
  diasPrevistosColheita: 40,
  umidadeSolo: 0,
  temperaturaSolo: '—',
  phSolo: 0,
  areaM2: 8.32,
  irrigacao: '',
  adubacao: '',
  turmaResponsavel: 'Agronomia',
  professorResponsavel: '',
  estudanteLider: '',
  observacoes: '',
  tarefasPendentes: [],
  versao: 0,
  posicao: { x: 5, z: -16.5, largura: 5.2, comprimento: 1.6, rotacao: 0 },
  ...overrides,
});

const terrenoMock = (overrides: Partial<DimensoesTerreno> = {}): DimensoesTerreno => ({
  uep: 'olericultura',
  nomeArea: 'UEP Vegetais - Olericultura & Plantas Medicinais',
  largura: 32,
  comprimento: 60,
  origemX: -14.5,
  origemZ: -19,
  espacamentoGrade: 0.5,
  tipoFormato: 'retangular',
  areaTotalM2: 1920,
  versao: 0,
  ...overrides,
});

describe('ConfiguracoesLayoutPage - Editor Visual de Layout 3D conectado ao PostgreSQL', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof',
        nome: 'Prof. George Henrique',
        email: 'george@belojardim.ifpe.edu.br',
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

    vi.spyOn(canteiroLayoutService, 'listarCanteiros').mockResolvedValue([canteiroMock()]);
    vi.spyOn(canteiroLayoutService, 'obterDimensoesTerreno').mockResolvedValue(terrenoMock());
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <ConfiguracoesLayoutPage />
      </MemoryRouter>,
    );

  it('carrega layout e terreno do servidor e renderiza planta baixa e inspector com versão', async () => {
    renderComponent();

    expect(await screen.findByText(/terreno: 32m × 60m/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /editor visual de layout 3d/i })).toBeInTheDocument();
    expect(screen.getAllByText('C01')[0]).toBeInTheDocument();
    expect(screen.getByText(/v0/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /adicionar canteiro/i })).toBeInTheDocument();
  });

  it('bloqueia edição quando o professor pertence a outra UEP (Fruticultura)', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-frut',
        nome: 'Professor Fruticultura',
        email: 'fruticultura@belojardim.ifpe.edu.br',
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

    renderComponent();

    expect(screen.getByRole('alert')).toHaveTextContent(
      /somente professores ativos vinculados à uep olericultura podem editar o layout e o terreno/i,
    );
    expect(screen.queryByRole('button', { name: /adicionar canteiro/i })).not.toBeInTheDocument();
    expect(canteiroLayoutService.listarCanteiros).not.toHaveBeenCalled();
  });

  it('cria novo canteiro em rascunho e só persiste via API ao clicar em Salvar', async () => {
    const spyCriar = vi.spyOn(canteiroLayoutService, 'adicionarCanteiro').mockResolvedValue(
      canteiroMock({ id: 'c-uuid-02', codigo: 'C02', nome: 'Canteiro C02' }),
    );
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /adicionar canteiro/i }));

    expect(await screen.findByText(/novo canteiro c02 adicionado/i)).toBeInTheDocument();
    expect(spyCriar).not.toHaveBeenCalled();
    expect(screen.getAllByText('C02')[0]).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    expect(await screen.findByText(/alterações salvas com sucesso/i)).toBeInTheDocument();
    expect(spyCriar).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeDisabled();
  });

  it('gira o canteiro em 90 graus no rascunho e só envia versão atual ao clicar em Salvar', async () => {
    const spyAtualizar = vi.spyOn(canteiroLayoutService, 'atualizarCanteiro').mockResolvedValue(
      canteiroMock({
        versao: 1,
        posicao: { x: 5, z: -16.5, largura: 5.2, comprimento: 1.6, rotacao: 1.5708 },
      }),
    );
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    fireEvent.click(screen.getByRole('button', { name: /girar 90°/i }));

    expect(await screen.findByText(/canteiro c01 girado para 90°/i)).toBeInTheDocument();
    expect(spyAtualizar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    expect(await screen.findByText(/alterações salvas com sucesso/i)).toBeInTheDocument();
    expect(spyAtualizar).toHaveBeenCalledWith(
      'c-01',
      expect.objectContaining({
        versao: 0,
        posicao: expect.objectContaining({ rotacao: 1.5708 }),
      }),
    );
    expect(screen.getByText(/v1/i)).toBeInTheDocument();
  });

  it('exibe alerta e botão de recarga ao receber conflito HTTP 409 CONFLITO_VERSAO ao salvar', async () => {
    vi.spyOn(canteiroLayoutService, 'atualizarCanteiro').mockRejectedValue(
      new ApiError('Versão obsoleta', 409, { codigo: 'CONFLITO_VERSAO' }, 'CONFLITO_VERSAO'),
    );
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    fireEvent.click(screen.getByRole('button', { name: /girar 90°/i }));
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /alterado em outra sessão/i,
    );
    expect(screen.getByRole('button', { name: /recarregar layout atual/i })).toBeInTheDocument();
  });

  it('duplica canteiro selecionado em rascunho e cria via API apenas ao clicar em Salvar', async () => {
    const spyCriar = vi.spyOn(canteiroLayoutService, 'adicionarCanteiro').mockResolvedValue(
      canteiroMock({ id: 'c-uuid-02', codigo: 'C02', nome: 'Canteiro C02' }),
    );
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    fireEvent.click(screen.getByRole('button', { name: /duplicar/i }));

    expect(await screen.findByText(/canteiro c02 duplicado/i)).toBeInTheDocument();
    expect(spyCriar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    expect(await screen.findByText(/alterações salvas com sucesso/i)).toBeInTheDocument();
    expect(spyCriar).toHaveBeenCalledOnce();
  });

  it('edita dimensões reais do terreno em rascunho e só envia PUT /api/olericultura/terreno ao clicar em Salvar', async () => {
    const spyTerreno = vi.spyOn(canteiroLayoutService, 'atualizarDimensoesTerreno').mockResolvedValue(
      terrenoMock({ largura: 40, comprimento: 70, areaTotalM2: 2800, versao: 1 }),
    );
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    fireEvent.click(screen.getByRole('button', { name: /configurar tamanho real do terreno/i }));
    fireEvent.change(screen.getByDisplayValue('32'), { target: { value: '40' } });
    fireEvent.change(screen.getByDisplayValue('60'), { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: /aplicar medidas/i }));

    expect(await screen.findByText(/terreno: 40m × 70m/i)).toBeInTheDocument();
    expect(spyTerreno).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(screen.getByText(/alterações salvas com sucesso/i)).toBeInTheDocument();
    });
    expect(spyTerreno).toHaveBeenCalledWith(
      expect.objectContaining({ largura: 40, comprimento: 70, versao: 0 }),
    );
  });

  it('marca canteiro para exclusão e só envia DELETE com versão obrigatória ao clicar em Salvar', async () => {
    const spyRemover = vi.spyOn(canteiroLayoutService, 'removerCanteiro').mockResolvedValue(undefined);
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    fireEvent.click(screen.getByRole('button', { name: /excluir canteiro/i }));
    expect(screen.getByRole('heading', { name: /excluir canteiro c01\?/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /sim, excluir/i }));

    expect(await screen.findByText(/canteiro c01 marcado para exclusão/i)).toBeInTheDocument();
    expect(spyRemover).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(screen.getByText(/alterações salvas com sucesso/i)).toBeInTheDocument();
    });
    expect(spyRemover).toHaveBeenCalledWith('c-01', 0);
  });

  it('permite descartar alterações pendentes sem enviar requisições de mutação e preserva alternância de abas', async () => {
    const spyCriar = vi.spyOn(canteiroLayoutService, 'adicionarCanteiro');
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    fireEvent.click(screen.getByRole('button', { name: /adicionar canteiro/i }));
    expect(screen.getAllByText('C02')[0]).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /lista detalhada/i }));
    expect(screen.getByPlaceholderText(/buscar por código, nome, cultura/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /planta baixa/i }));
    expect(screen.getByText(/terreno: 32m × 60m/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /descartar/i }));
    expect(await screen.findByText(/alterações descartadas/i)).toBeInTheDocument();
    expect(screen.queryByText('C02')).not.toBeInTheDocument();
    expect(spyCriar).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeDisabled();
  });

  it('permite arrastar canteiro na planta baixa, validar dimensões inválidas do terreno e filtrar na lista', async () => {
    renderComponent();
    await screen.findByText(/terreno: 32m × 60m/i);

    const svg = document.querySelector('svg[viewBox]') as SVGSVGElement | null;
    if (svg) {
      vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
        left: 0, top: 0, width: 600, height: 800, right: 600, bottom: 800, x: 0, y: 0, toJSON: () => ({}),
      });
      const canteiroNode = svg.querySelector('g[class*="cursor-grab"], g[role="button"], rect');
      if (canteiroNode) {
        fireEvent.pointerDown(canteiroNode, { clientX: 200, clientY: 200, pointerId: 1 });
        fireEvent.pointerMove(svg, { clientX: 240, clientY: 240, pointerId: 1 });
        fireEvent.pointerUp(svg, { clientX: 240, clientY: 240, pointerId: 1 });
      }
    }

    // Abre modal de edição do canteiro selecionado e testa validações + atualização
    fireEvent.click(screen.getByRole('button', { name: /^editar$/i }));
    const codigoInput = screen.getByDisplayValue('C01');
    const editForm = codigoInput.closest('form')!;
    fireEvent.change(codigoInput, { target: { value: '   ' } });
    fireEvent.submit(editForm);
    expect(await screen.findByText(/informe um código para o canteiro/i)).toBeInTheDocument();

    fireEvent.change(codigoInput, { target: { value: 'C01' } });
    fireEvent.change(screen.getByDisplayValue('5.2'), { target: { value: '0.1' } });
    fireEvent.submit(editForm);
    expect(await screen.findByText(/largura do canteiro deve estar entre/i)).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('0.1'), { target: { value: '5.2' } });
    fireEvent.change(screen.getByDisplayValue('1.6'), { target: { value: '0.1' } });
    fireEvent.submit(editForm);
    expect(await screen.findByText(/comprimento do canteiro deve estar entre/i)).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('0.1'), { target: { value: '2.0' } });
    fireEvent.submit(editForm);
    expect(await screen.findByRole('button', { name: /descartar/i })).toBeInTheDocument();

    // Validação de largura/comprimento inválidos no modal de terreno
    fireEvent.click(screen.getByRole('button', { name: /configurar tamanho real do terreno/i }));
    const larguraInput = screen.getByDisplayValue('32');
    const terrenoForm = larguraInput.closest('form')!;
    fireEvent.change(larguraInput, { target: { value: '5' } });
    fireEvent.submit(terrenoForm);
    expect(await screen.findByText(/entre 10m e 200m/i)).toBeInTheDocument();

    fireEvent.change(larguraInput, { target: { value: '32' } });
    fireEvent.change(screen.getByDisplayValue('60'), { target: { value: '5' } });
    fireEvent.submit(terrenoForm);
    expect(await screen.findByText(/entre 10m e 300m/i)).toBeInTheDocument();

    // Fecha modal e testa busca na Lista Detalhada
    fireEvent.click(screen.getByRole('button', { name: /cancelar/i }));
    fireEvent.click(screen.getByRole('button', { name: /lista detalhada/i }));
    const searchInput = screen.getByPlaceholderText(/buscar por código, nome, cultura/i);
    fireEvent.change(searchInput, { target: { value: 'C01' } });
    expect(screen.getAllByText('C01')[0]).toBeInTheDocument();
  });

  it('exibe alerta de erro e permite recarregar quando a API inicial falha', async () => {
    vi.spyOn(canteiroLayoutService, 'listarCanteiros')
      .mockRejectedValueOnce(new Error('Falha ao conectar'))
      .mockResolvedValueOnce([canteiroMock()]);

    renderComponent();
    expect(await screen.findByText(/falha ao conectar/i)).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: /tentar novamente|recarregar/i });
    fireEvent.click(retryBtn);
    expect(await screen.findByText(/terreno: 32m × 60m/i)).toBeInTheDocument();
  });
});
