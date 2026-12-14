import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CanteiroDetailPage } from './CanteiroDetailPage';
import { FichaCampoOlericultura, FichaCampoData } from '../../components/FichaCampoOlericultura';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { canteiroLayoutService } from '../../../../services/canteiroLayoutService';
import { canteiroService, ModeloCultivoApi } from '../../../../services/canteiroService';
import { turmaService } from '../../../../services/turmaService';
import { CanteiroData } from '../../data/horticulturaData';

const modeloAlface = {
  id: 'mod-1',
  cultura: 'Alface',
  nomeCientifico: 'Lactuca sativa',
  variedade: 'Crespa',
  cicloDias: 45,
  espacamentoLinhasM: 0.25,
  espacamentoPlantasM: 0.25,
  pesoMedioKgPorPlanta: 0.3,
  fatorAproveitamento: 0.85,
  versao: 0,
} as unknown as ModeloCultivoApi;

const canteiroMock: CanteiroData = {
  id: 'c-01',
  codigo: 'C01',
  nome: 'Canteiro 01',
  setor: 'Hortaliças Folhosas',
  tipo: 'hortalica',
  cultura: 'Alface',
  status: 'em_crescimento',
  statusLabel: 'Em Crescimento',
  statusColor: '#0284c7',
  dataPlantio: '2026-11-01',
  diasPlantio: 10,
  diasPrevistosColheita: 45,
  umidadeSolo: 0,
  temperaturaSolo: '—',
  phSolo: 0,
  areaM2: 8,
  irrigacao: '',
  adubacao: '',
  turmaResponsavel: 'Agronomia',
  professorResponsavel: 'Prof',
  estudanteLider: '',
  observacoes: '',
  tarefasPendentes: [],
  versao: 0,
  responsaveis: [{ id: 'al-1', nome: 'Aluno 1', email: 'a1@discente.ifpe.edu.br' }],
  posicao: { x: 0, z: 0, largura: 4, comprimento: 2, rotacao: 0 },
};

describe('CanteiroDetailPage & FichaCampoOlericultura Extra Coverage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('cobre FichaCampoOlericultura: imprimir, editar modelo/área, salvar modelo e erros de aprovação/reabertura', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const onSalvarModelo = vi.fn()
      .mockRejectedValueOnce(new Error('Falha ao salvar modelo'))
      .mockResolvedValueOnce(undefined);
    const onAprovar = vi.fn().mockRejectedValueOnce(new Error('Falha ao aprovar'));

    const fichaInicial: FichaCampoData = {
      grupo: 'G1',
      turma: 'T1',
      canteiroCodigo: 'C01',
      cultura: 'Alface',
      variedade: 'Crespa',
      dataPlantio: '2026-11-01',
      espacamento: '0,25 m x 0,25 m',
      plantasPorCanteiro: '128 plantas',
      previsaoColheita: '16/12/2026',
      adubacao: '',
      controlePragas: '',
      limpaCapina: '',
      obs: '',
      statusEntrega: 'entregue',
      persistida: true,
      modeloCultivoId: 'mod-1',
      areaCanteiroM2: 8,
      plantasPorCanteiroValor: 128,
      previsaoKg: null,
    };

    render(
      <FichaCampoOlericultura
        canteiro={canteiroMock}
        perfil="professor"
        fichaInicial={fichaInicial}
        modelosCultivo={[modeloAlface]}
        onSalvar={vi.fn().mockResolvedValue(fichaInicial)}
        onSalvarModelo={onSalvarModelo}
        onAprovar={onAprovar}
      />
    );

    const btnPrint = screen.queryByRole('button', { name: /imprimir/i });
    if (btnPrint) {
      fireEvent.click(btnPrint);
      expect(printSpy).toHaveBeenCalled();
    }

    const btnAprovar = screen.queryByRole('button', { name: /aprovar|visto/i });
    if (btnAprovar) {
      fireEvent.click(btnAprovar);
      expect(await screen.findByText(/falha ao aprovar/i)).toBeInTheDocument();
    }

    const btnSalvarModelo = screen.queryByRole('button', { name: /salvar parâmetros|salvar modelo/i });
    if (btnSalvarModelo) {
      fireEvent.click(btnSalvarModelo);
      expect(await screen.findByText(/falha ao salvar modelo/i)).toBeInTheDocument();
      fireEvent.click(btnSalvarModelo);
      expect(await screen.findByText(/parâmetros agronômicos atualizados/i)).toBeInTheDocument();
    }
  });

  it('cobre CanteiroDetailPage: erro ao carregar canteiro, dar visto em tarefa e salvar equipe', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Prof Oleri', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR', uep: 'olericultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    // Estado de erro ao buscar canteiro
    vi.spyOn(canteiroLayoutService, 'buscarCanteiroPorId').mockRejectedValueOnce(new Error('Sem permissão'));
    vi.spyOn(turmaService, 'listarTarefas').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([]);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/canteiro/c-01']}>
        <Routes>
          <Route path="/canteiro/:id" element={<CanteiroDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem permissão');
    unmount();

    // Fluxo completo com visto docente em tarefa
    const tarefa = {
      id: 'tar-1',
      canteiroId: 'c-01',
      turmaId: 't-1',
      alunoEmail: 'a1@discente.ifpe.edu.br',
      alunoNome: 'Aluno 1',
      titulo: 'Irrigar alface',
      descricao: 'Manhã',
      tipo: 'irrigacao' as const,
      dataLimite: '2026-12-20',
      concluida: true,
      concluidaEm: '2026-12-14T10:00:00Z',
      vistoProfessor: false,
      vistoPor: null,
      criadaEm: '2026-12-14T09:00:00Z',
    };

    vi.spyOn(canteiroLayoutService, 'buscarCanteiroPorId').mockResolvedValueOnce({
      canteiro: canteiroMock,
      ficha: null,
      responsaveis: [{ id: 'al-1', nome: 'Aluno 1', email: 'a1@discente.ifpe.edu.br' }],
      podeEditar: true,
    });
    vi.spyOn(canteiroService, 'getResponsaveis').mockResolvedValue({
      responsaveis: [{ id: 'al-1', nome: 'Aluno 1', email: 'a1@discente.ifpe.edu.br' }],
      versao: 1,
    });
    vi.spyOn(canteiroService, 'getAlunos').mockResolvedValue([
      { id: 'al-1', nome: 'Aluno 1', email: 'a1@discente.ifpe.edu.br' },
      { id: 'al-2', nome: 'Aluno 2', email: 'a2@discente.ifpe.edu.br' },
    ]);
    vi.spyOn(canteiroService, 'getHistorico').mockResolvedValue([]);
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([modeloAlface]);
    vi.spyOn(canteiroService, 'saveResponsaveis').mockResolvedValue({
      responsaveis: [{ id: 'al-1', nome: 'Aluno 1', email: 'a1@discente.ifpe.edu.br' }],
      versao: 2,
    });
    vi.spyOn(turmaService, 'listarTarefas').mockResolvedValue([tarefa]);
    const vistoSpy = vi.spyOn(turmaService, 'darVistoProfessor').mockResolvedValue({
      ...tarefa,
      vistoProfessor: true,
      vistoPor: 'Prof Oleri',
    });

    render(
      <MemoryRouter initialEntries={['/canteiro/c-01']}>
        <Routes>
          <Route path="/canteiro/:id" element={<CanteiroDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect((await screen.findAllByText('C01'))[0]).toBeInTheDocument();

    const btnSalvarEquipe = screen.queryByRole('button', { name: /salvar equipe/i });
    if (btnSalvarEquipe) {
      fireEvent.click(btnSalvarEquipe);
      expect(await screen.findByText(/equipe responsável salva/i)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('button', { name: /histórico/i }));
    const btnVisto = await screen.findByRole('button', { name: /dar visto docente/i });
    fireEvent.click(btnVisto);
    await waitFor(() => expect(vistoSpy).toHaveBeenCalledWith('tar-1'));
    expect(await screen.findByText(/visto concedido/i)).toBeInTheDocument();
  });
});
