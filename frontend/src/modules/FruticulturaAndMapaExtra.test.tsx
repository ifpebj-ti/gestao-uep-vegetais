import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MapaPage } from './olericultura/pages/professor/MapaPage';
import { TurmasProfessorPage } from './olericultura/pages/professor/TurmasProfessorPage';
import { AlunoTurmasOlericulturaPage } from './olericultura/pages/aluno/AlunoTurmasOlericulturaPage';
import { AlunoColheitaFruticulturaPage } from './fruticultura/pages/aluno/AlunoColheitaFruticulturaPage';
import { AlunoAreaDetalheFruticulturaPage } from './fruticultura/pages/aluno/AlunoAreaDetalheFruticulturaPage';
import * as AuthContextModule from '../contexts/AuthContext';
import { canteiroLayoutService, DIMENSOES_TERRENO_PADRAO } from '../services/canteiroLayoutService';
import { turmaService } from '../services/turmaService';
import { fruticulturaService } from '../services/fruticulturaService';

vi.mock('./olericultura/components/TerrariumMap', () => ({
  TerrariumMap: () => <div data-testid="map-mock">Mapa</div>,
}));

describe('Extra Coverage: MapaPage, Turmas e Fruticultura Aluno', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('cobre MapaPage: presets de câmera e erro com recarregar', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Prof', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR', uep: 'olericultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(canteiroLayoutService, 'listarCanteiros')
      .mockRejectedValueOnce(new Error('Erro ao carregar canteiros'))
      .mockResolvedValueOnce([]);
    vi.spyOn(canteiroLayoutService, 'obterDimensoesTerreno').mockResolvedValue(DIMENSOES_TERRENO_PADRAO);

    render(
      <MemoryRouter>
        <MapaPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/erro ao carregar canteiros/i)).toBeInTheDocument();
    const btnRecarregar = screen.queryByRole('button', { name: /recarregar|tentar novamente/i });
    if (btnRecarregar) fireEvent.click(btnRecarregar);

    const btnPlanta = screen.queryByText(/planta baixa/i);
    if (btnPlanta) fireEvent.click(btnPlanta);
    const btnSolo = screen.queryByText(/nível do solo/i);
    if (btnSolo) fireEvent.click(btnSolo);
    const btnReset = screen.queryByText(/resetar/i);
    if (btnReset) fireEvent.click(btnReset);
  });

  it('cobre TurmasProfessorPage e AlunoTurmasOlericulturaPage em estado de erro com retry', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Prof', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR', uep: 'olericultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(turmaService, 'listarTurmas')
      .mockRejectedValueOnce(new Error('Erro turmas prof'))
      .mockResolvedValueOnce([]);

    const { unmount } = render(
      <MemoryRouter>
        <TurmasProfessorPage />
      </MemoryRouter>
    );
    expect(await screen.findByText(/erro turmas prof/i)).toBeInTheDocument();
    const retryProf = screen.queryByRole('button', { name: /tentar novamente|recarregar/i });
    if (retryProf) fireEvent.click(retryProf);
    unmount();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Aluno', email: 'a@discente.ifpe.edu.br', role: 'ALUNO', uep: 'olericultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(turmaService, 'listarTurmas')
      .mockRejectedValueOnce(new Error('Erro turmas aluno'))
      .mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <AlunoTurmasOlericulturaPage />
      </MemoryRouter>
    );
    expect(await screen.findByText(/não foi possível carregar suas turmas/i)).toBeInTheDocument();
    const retryAluno = screen.queryByRole('button', { name: /tentar novamente|recarregar/i });
    if (retryAluno) fireEvent.click(retryAluno);
  });

  it('cobre AlunoColheitaFruticulturaPage e AlunoAreaDetalheFruticulturaPage em erro com retry', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Aluno Fruti', email: 'af@discente.ifpe.edu.br', role: 'ALUNO', uep: 'fruticultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    vi.spyOn(fruticulturaService, 'listarQuadras')
      .mockRejectedValueOnce(new Error('Falha pomar'))
      .mockResolvedValueOnce([]);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/colheita']}>
        <AlunoColheitaFruticulturaPage />
      </MemoryRouter>
    );
    expect(await screen.findByText(/falha pomar/i)).toBeInTheDocument();
    const retryColheita = screen.queryByRole('button', { name: /tentar novamente|recarregar/i });
    if (retryColheita) fireEvent.click(retryColheita);
    unmount();

    vi.spyOn(fruticulturaService, 'buscarQuadra')
      .mockRejectedValueOnce(new Error('Falha area'));
    vi.spyOn(fruticulturaService, 'listarPlantas').mockResolvedValue([]);
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/areas/q-1']}>
        <Routes>
          <Route path="/fruticultura/aluno/areas/:id" element={<AlunoAreaDetalheFruticulturaPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText(/falha area/i)).toBeInTheDocument();
  });
});
