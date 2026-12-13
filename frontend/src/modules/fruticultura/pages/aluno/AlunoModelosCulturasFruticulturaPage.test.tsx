import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoModelosCulturasFruticulturaPage } from './AlunoModelosCulturasFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { canteiroService } from '../../../../services/canteiroService';
import { ApiError } from '../../../../services/apiClient';

describe('AlunoModelosCulturasFruticulturaPage', () => {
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

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/fruticultura/aluno/modelos-culturas']}>
        <AlunoModelosCulturasFruticulturaPage />
      </MemoryRouter>
    );

  it('exibe modelos em modo somente leitura e permite busca por cultura', async () => {
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([
      {
        id: 'mod-1',
        versao: 0,
        cultura: 'Goiaba',
        variedade: 'Paluma',
        categoria: 'Frutífera',
        cicloDias: 180,
        espacamentoLinhasM: 5,
        espacamentoPlantasM: 5,
        produtividadeKgPorPlanta: 25,
        pesoMedioKgPorUnidade: null,
        pesoMedioKgPorPlanta: 25,
        unidadeProducao: 'KG',
        fatorAproveitamento: 0.9,
        ativo: true,
      },
    ]);

    renderPage();

    expect(await screen.findByText('Goiaba')).toBeInTheDocument();
    expect(screen.getByText(/Variedade: Paluma/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /novo modelo/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/buscar modelo de cultura/i), {
      target: { value: 'manga' },
    });
    expect(screen.getByText(/nenhum modelo de cultura disponível/i)).toBeInTheDocument();
  });

  it('exibe erro quando serviço falha', async () => {
    vi.spyOn(canteiroService, 'getModelosCultivo').mockRejectedValue(
      new ApiError('Erro ao consultar modelos', 500)
    );

    renderPage();
    expect(await screen.findByText(/Erro ao consultar modelos/i)).toBeInTheDocument();
  });

  it('bloqueia acesso de aluno de outra UEP', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-oleri',
        nome: 'Aluno Oleri',
        email: 'oleri@discente.ifpe.edu.br',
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

    renderPage();
    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
  });
});
