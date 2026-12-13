import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { TurmasFruticulturaPage } from './TurmasFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { turmaService, TurmaApi } from '../../../../services/turmaService';
import { ApiError } from '../../../../services/apiClient';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('TurmasFruticulturaPage', () => {
  const turmaFrut1: TurmaApi = {
    id: 'turma-fruti-1',
    codigo: 'POMAR901',
    nome: 'Fruticultura Tropical Aplicada',
    professorId: 'prof-1',
    professorNome: 'Docente Fruticultura',
    uep: 'fruticultura',
    anoSemestre: '2026.2',
    quantidadeAlunos: 14,
    criadaEm: '2026-08-10T10:00:00.000Z',
  };

  const mockAuth = (
    overrides?: Partial<NonNullable<ReturnType<typeof AuthContextModule.useAuth>['user']>>
  ) => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Docente Fruticultura',
        email: 'docente.fruti@exemplo.edu',
        role: 'PROFESSOR',
        uep: 'fruticultura',
        ...overrides,
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
  };

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/fruticultura/professor/turmas']}>
        <TurmasFruticulturaPage />
      </MemoryRouter>
    );

  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    mockAuth();
  });

  it('deve renderizar a página e exibir turmas da API para professor de Fruticultura', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([turmaFrut1]);

    renderPage();

    expect(screen.getByText(/carregando turmas do pomar/i)).toBeInTheDocument();

    expect(await screen.findByText('Fruticultura Tropical Aplicada')).toBeInTheDocument();
    expect(screen.getByText('POMAR901')).toBeInTheDocument();
    expect(screen.getByText('14 alunos vinculados')).toBeInTheDocument();
    expect(screen.getByText(/turmas ativas \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/minhas turmas • uep fruticultura/i)).toBeInTheDocument();
  });

  it('deve exibir estado vazio sem dados fictícios nem dependência de localStorage', async () => {
    localStorage.setItem(
      'terrarium_turmas',
      JSON.stringify([{ id: 'seed', codigo: 'FAKELOCAL', nome: 'Turma Fictícia Local' }])
    );
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText(/nenhuma turma cadastrada no momento/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /nova turma/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /atualizar/i })).not.toBeInTheDocument();
    expect(screen.queryByText('FAKELOCAL')).not.toBeInTheDocument();
    expect(screen.queryByText('Turma Fictícia Local')).not.toBeInTheDocument();
    expect(screen.queryByText('AGRO-459')).not.toBeInTheDocument();
    expect(screen.queryByText('FRUT-102')).not.toBeInTheDocument();
  });

  it('deve preservar isolamento de UEP e nunca exibir turmas de Olericultura na lista', async () => {
    const turmaOlericultura: TurmaApi = {
      id: 'turma-oleri-1',
      codigo: 'OLERI888',
      nome: 'Olericultura Geral',
      professorId: 'prof-2',
      professorNome: 'Outro Docente',
      uep: 'olericultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 9,
      criadaEm: '2026-08-12T10:00:00.000Z',
    };
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([turmaFrut1, turmaOlericultura]);

    renderPage();

    expect(await screen.findByText('Fruticultura Tropical Aplicada')).toBeInTheDocument();
    expect(screen.queryByText('Olericultura Geral')).not.toBeInTheDocument();
    expect(screen.queryByText('OLERI888')).not.toBeInTheDocument();
    expect(screen.getByText(/turmas ativas \(1\)/i)).toBeInTheDocument();
  });

  it('deve criar uma nova turma via POST /api/turmas e exibir código retornado pelo backend', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    const turmaCriada: TurmaApi = {
      id: 'turma-nova-1',
      codigo: 'FRUT2026',
      nome: 'Manejo de Pomar I',
      professorId: 'prof-1',
      professorNome: 'Docente Fruticultura',
      uep: 'fruticultura',
      anoSemestre: '2026.2',
      quantidadeAlunos: 0,
      criadaEm: '2026-09-01T12:00:00.000Z',
    };
    const criarSpy = vi.spyOn(turmaService, 'criarTurmaApi').mockResolvedValue(turmaCriada);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /criar turma agora/i }));

    fireEvent.change(screen.getByLabelText(/nome da turma \/ disciplina/i), {
      target: { value: 'Manejo de Pomar I' },
    });
    fireEvent.change(screen.getByLabelText(/ano \/ semestre/i), {
      target: { value: '2026.2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^criar turma$/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledWith({
        nome: 'Manejo de Pomar I',
        anoSemestre: '2026.2',
      });
    });

    expect(await screen.findByText('Manejo de Pomar I')).toBeInTheDocument();
    expect(screen.getByText('FRUT2026')).toBeInTheDocument();
    expect(screen.getByText(/turma "manejo de pomar i" criada com sucesso/i)).toBeInTheDocument();
  });

  it('deve validar campos obrigatórios e exibir erro caso POST /api/turmas falhe', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    vi.spyOn(turmaService, 'criarTurmaApi').mockRejectedValue(
      new ApiError('Erro interno ao criar turma.', 500)
    );

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /criar turma agora/i }));
    fireEvent.click(screen.getByRole('button', { name: /^criar turma$/i }));
    expect(screen.getByText(/informe o nome ou disciplina da turma/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/nome da turma \/ disciplina/i), {
      target: { value: 'Pomar Experimental' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^criar turma$/i }));

    expect(await screen.findByText(/erro interno ao criar turma/i)).toBeInTheDocument();
  });

  it('deve exibir erro de comunicação com a API e permitir recuperação ao tentar novamente', async () => {
    const listarSpy = vi
      .spyOn(turmaService, 'listarTurmasApi')
      .mockRejectedValueOnce(new ApiError('Servidor indisponível no momento.', 503))
      .mockResolvedValueOnce([turmaFrut1]);

    renderPage();

    expect(await screen.findByText(/não foi possível carregar suas turmas/i)).toBeInTheDocument();
    expect(screen.getByText(/servidor indisponível no momento/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(await screen.findByText('Fruticultura Tropical Aplicada')).toBeInTheDocument();
    expect(listarSpy).toHaveBeenCalledTimes(2);
  });

  it('deve exibir botão Nova Turma no cabeçalho da listagem apenas quando houver turmas cadastradas', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([turmaFrut1]);

    renderPage();
    expect(await screen.findByText('Fruticultura Tropical Aplicada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /nova turma/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /atualizar/i })).not.toBeInTheDocument();
  });

  it('deve navegar para detalhes da turma e copiar código de acesso', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([turmaFrut1]);

    renderPage();
    await screen.findByText('Fruticultura Tropical Aplicada');

    fireEvent.click(screen.getByRole('button', { name: /copiar/i }));
    expect(writeText).toHaveBeenCalledWith('POMAR901');
    expect(await screen.findByText('Copiado!')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /ver detalhes \(14\)/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/fruticultura/professor/turmas/turma-fruti-1');
  });

  it('SEGURANÇA: deve negar acesso se usuário não for PROFESSOR de Fruticultura (sem inferência por e-mail)', () => {
    const listarSpy = vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    mockAuth({
      email: 'docente@belojardim.ifpe.edu.br',
      role: 'ALUNO',
      uep: 'fruticultura',
    });

    renderPage();

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(listarSpy).not.toHaveBeenCalled();
  });

  it('SEGURANÇA: deve negar acesso quando professor pertence à UEP Olericultura', () => {
    const listarSpy = vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    mockAuth({
      role: 'PROFESSOR',
      uep: 'olericultura',
    });

    renderPage();

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(listarSpy).not.toHaveBeenCalled();
  });
});
