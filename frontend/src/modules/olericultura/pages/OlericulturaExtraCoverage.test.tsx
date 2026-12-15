import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { TerrariumMenu } from '../components/TerrariumMenu';
import { IrrigacaoOlericulturaPage } from '../pages/IrrigacaoOlericulturaPage';
import { GestaoCanteirosPage } from '../pages/professor/GestaoCanteirosPage';
import { AlunoMapaPage } from '../pages/aluno/AlunoMapaPage';
import { obterSetorPorCultura } from '../data/horticulturaData';
import * as AuthContextModule from '../../../contexts/AuthContext';
import { canteiroLayoutService, DIMENSOES_TERRENO_PADRAO } from '../../../services/canteiroLayoutService';
import { turmaService } from '../../../services/turmaService';

vi.mock('../components/TerrariumMap', () => ({
  TerrariumMap: ({ onSelectCanteiro }: { onSelectCanteiro?: (c: unknown) => void }) => (
    <div data-testid="terrarium-map-mock">
      <button
        type="button"
        onClick={() => onSelectCanteiro?.({ id: 'c-01', codigo: 'C01', tipo: 'hortalica' })}
      >
        Selecionar C01
      </button>
    </div>
  ),
}));

vi.mock('../components/CronogramaSemanal', () => ({
  CronogramaSemanal: () => <div>Cronograma Mock</div>,
}));

describe('Olericultura Extra Coverage Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('cobre obterSetorPorCultura em horticulturaData', () => {
    expect(obterSetorPorCultura('Alface')).toBeTruthy();
    expect(obterSetorPorCultura('Cenoura')).toBeTruthy();
    expect(obterSetorPorCultura('Tomate')).toBeTruthy();
    expect(obterSetorPorCultura('Erva-doce')).toBeNull();
    expect(obterSetorPorCultura('')).toBeNull();
  });

  it('cobre TerrariumMenu para PROFESSOR, ADMIN e logout', async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    const onFocusLocation = vi.fn();

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Prof Oleri', email: 'p@belojardim.ifpe.edu.br', role: 'PROFESSOR', uep: 'olericultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/colheita']}>
        <TerrariumMenu isOpen={true} onClose={onClose} onFocusLocation={onFocusLocation} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('Mapa'));
    fireEvent.click(screen.getByText('Gestão de Canteiros'));
    fireEvent.click(screen.getByText('Colheita'));
    fireEvent.click(screen.getByText('Segurança da Conta'));
    fireEvent.click(screen.getByText('Configurações & Layout 3D'));
    fireEvent.click(screen.getByText('Minhas Turmas & Códigos'));
    fireEvent.click(screen.getByText('Sair da Conta'));

    await waitFor(() => expect(logout).toHaveBeenCalled());
    unmount();

    // Admin view in TerrariumMenu
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Admin', email: 'a@belojardim.ifpe.edu.br', role: 'ADMIN' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout,
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <TerrariumMenu isOpen={true} onClose={onClose} />
      </MemoryRouter>
    );
    expect(screen.getByText('Painel do Administrador')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Painel do Administrador'));
  });

  it('cobre IrrigacaoOlericulturaPage e GestaoCanteirosPage abrindo menu', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Aluno', email: 'a@discente.ifpe.edu.br', role: 'ALUNO', uep: 'olericultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/olericultura/aluno/irrigacao']}>
        <IrrigacaoOlericulturaPage />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /abrir menu do sistema/i }));
    expect(screen.getByText('Módulos do Terrarium')).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={['/gestao-canteiros']}>
        <GestaoCanteirosPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Cronograma Mock')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /abrir menu/i }));
  });

  it('cobre AlunoMapaPage: presets de câmera, erro de servidor com retry e alternância de tarefa', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { token: 't', nome: 'Aluno Teste', email: 'a@discente.ifpe.edu.br', role: 'ALUNO', uep: 'olericultura' },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      loginWithGoogle: vi.fn(),
      completeMfaLogin: vi.fn(),
      logout: vi.fn(),
    });

    const tarefa = {
      id: 'tar-1',
      canteiroId: 'c-01',
      turmaId: 't-1',
      alunoEmail: 'a@discente.ifpe.edu.br',
      alunoNome: 'Aluno Teste',
      titulo: 'Regar alface',
      descricao: 'Usar crivo fino',
      tipo: 'irrigacao' as const,
      dataLimite: null,
      concluida: false,
      concluidaEm: null,
      vistoProfessor: false,
      vistoPor: null,
      criadaEm: '2026-12-14T10:00:00Z',
    };

    vi.spyOn(turmaService, 'listarTurmas')
      .mockRejectedValueOnce(new Error('Falha temporária'))
      .mockResolvedValueOnce([{
        id: 't-1',
        codigo: 'OLER2026',
        nome: 'Turma Oleri',
        professorId: 'p-1',
        professorNome: 'Prof',
        uep: 'olericultura',
        anoSemestre: '2026.2',
        quantidadeAlunos: 1,
        criadaEm: '2026-12-01T00:00:00Z',
      }]);
    vi.spyOn(canteiroLayoutService, 'listarCanteiros').mockResolvedValue([]);
    vi.spyOn(canteiroLayoutService, 'obterDimensoesTerreno').mockResolvedValue(DIMENSOES_TERRENO_PADRAO);
    vi.spyOn(turmaService, 'listarTarefas').mockResolvedValue([tarefa]);
    const toggleSpy = vi.spyOn(turmaService, 'alternarStatusTarefa').mockResolvedValue({ ...tarefa, concluida: true });

    render(
      <MemoryRouter initialEntries={['/olericultura/aluno/mapa']}>
        <AlunoMapaPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Falha temporária');
    fireEvent.click(screen.getByRole('button', { name: /recarregar/i }));

    fireEvent.click(screen.getByText(/Planta Baixa \(2D\)/i));
    fireEvent.click(screen.getByText(/Nível do Solo/i));
    fireEvent.click(screen.getByText(/Resetar/i));
    fireEvent.click(screen.getByText('Selecionar C01'));

    fireEvent.click(screen.getByRole('button', { name: /abrir menu de navegação/i }));
    fireEvent.click(screen.getByRole('button', { name: /meus canteiros/i }));

    const checkbox = await screen.findByRole('checkbox');
    fireEvent.click(checkbox);
    await waitFor(() => expect(toggleSpy).toHaveBeenCalledWith('tar-1', true));
  });
});
