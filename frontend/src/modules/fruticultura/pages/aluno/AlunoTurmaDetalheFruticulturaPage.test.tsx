import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AlunoTurmaDetalheFruticulturaPage } from './AlunoTurmaDetalheFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { turmaService } from '../../../../services/turmaService';
import { fruticulturaService } from '../../../../services/fruticulturaService';

describe('AlunoTurmaDetalheFruticulturaPage', () => {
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

  const renderPage = (turmaId = 't-1') =>
    render(
      <MemoryRouter initialEntries={[`/fruticultura/aluno/turmas/${turmaId}`]}>
        <Routes>
          <Route
            path="/fruticultura/aluno/turmas/:id"
            element={<AlunoTurmaDetalheFruticulturaPage />}
          />
        </Routes>
      </MemoryRouter>
    );

  it('exibe detalhes da turma e quadras vinculadas ao aluno', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([
      {
        id: 't-1',
        codigo: 'FRUT2026',
        nome: 'Fruticultura I',
        professorId: 'p-1',
        professorNome: 'Profª. Isabela',
        uep: 'fruticultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 12,
        criadaEm: '2026-09-01T10:00:00Z',
      },
    ]);
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      {
        id: 'goiaba-1',
        codigo: 'GO1',
        nome: 'Quadra Goiaba 1',
        uep: 'fruticultura',
        tipo: 'fruteira',
        tipoFruteira: 'goiaba',
        culturas: ['Goiaba Paluma'],
        origemXPx: 10,
        origemYPx: 10,
        colunas: 4,
        linhas: 3,
        passoXPx: 10,
        passoYPx: 10,
        larguraPx: 10,
        alturaPx: 10,
        rotacaoGraus: 0,
        ativo: true,
        versao: 1,
        plantas: [],
        responsaveis: [
          { id: 'a-1', nome: 'Discente Fruticultura', email: 'aluno.fruti@discente.ifpe.edu.br' },
        ],
        podeEditar: false,
      },
    ]);

    renderPage('t-1');

    expect(await screen.findByRole('heading', { name: 'Fruticultura I' })).toBeInTheDocument();
    expect(screen.getByText(/Quadra Goiaba 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Goiaba Paluma/i)).toBeInTheDocument();
  });

  it('exibe alerta quando turma não é encontrada ou pertence a outra UEP', async () => {
    vi.spyOn(turmaService, 'listarTurmasApi').mockResolvedValue([]);
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);

    renderPage('inexistente');

    expect(
      await screen.findByRole('heading', { name: /Turma não encontrada/i })
    ).toBeInTheDocument();
  });

  it('bloqueia acesso de perfil não autorizado', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof',
        nome: 'Prof',
        email: 'prof@belojardim.ifpe.edu.br',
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

    renderPage('t-1');
    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
  });
});
