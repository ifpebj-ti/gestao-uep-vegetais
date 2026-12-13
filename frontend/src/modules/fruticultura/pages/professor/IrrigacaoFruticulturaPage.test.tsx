import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { IrrigacaoFruticulturaPage } from './IrrigacaoFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('IrrigacaoFruticulturaPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-prof-fruti',
        nome: 'Docente Fruticultura',
        email: 'docente@exemplo.edu',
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

  it('deve exibir a tela de funcionalidade em desenvolvimento sem chamadas de API nem formulários', () => {
    const quadrasSpy = vi.spyOn(fruticulturaService, 'listarQuadras');
    const equipsSpy = vi.spyOn(fruticulturaService, 'listarEquipamentos');
    const manejosSpy = vi.spyOn(fruticulturaService, 'listarManejos');

    render(
      <MemoryRouter>
        <IrrigacaoFruticulturaPage />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: /irrigação em desenvolvimento/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Esta funcionalidade está sendo preparada e estará disponível em uma versão futura do Terrarium\. Estamos trabalhando para oferecer uma experiência completa de gerenciamento e monitoramento da irrigação\./i
      )
    ).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /registrar irrigação/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/equipamentos de irrigação/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/registros por área/i)).not.toBeInTheDocument();

    expect(quadrasSpy).not.toHaveBeenCalled();
    expect(equipsSpy).not.toHaveBeenCalled();
    expect(manejosSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /voltar à página anterior/i }));
    expect(mockNavigate).toHaveBeenCalled();
  });

  it('SEGURANÇA: deve bloquear acesso se usuário não for PROFESSOR de Fruticultura', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-aluno',
        nome: 'Aluno',
        email: 'aluno@exemplo.edu',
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

    render(
      <MemoryRouter>
        <IrrigacaoFruticulturaPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
  });
});
