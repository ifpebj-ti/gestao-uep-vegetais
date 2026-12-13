import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ModelosCulturasFruticulturaPage } from './ModelosCulturasFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { canteiroService, ModeloCultivoApi } from '../../../../services/canteiroService';
import { ApiError } from '../../../../services/apiClient';

describe('ModelosCulturasFruticulturaPage', () => {
  const modeloExistente: ModeloCultivoApi = {
    id: 'mod-1',
    versao: 0,
    cultura: 'Goiaba',
    variedade: 'Paluma',
    categoria: 'Frutífera',
    cicloDias: 180,
    espacamentoLinhasM: 4,
    espacamentoPlantasM: 4,
    produtividadeKgPorPlanta: 12,
    pesoMedioKgPorUnidade: null,
    pesoMedioKgPorPlanta: 12,
    unidadeProducao: 'KG',
    fatorAproveitamento: 0.85,
    ativo: true,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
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

  it('deve validar, criar e editar modelo de cultura frutífera via API', async () => {
    vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([modeloExistente]);
    const criarSpy = vi.spyOn(canteiroService, 'createModeloCultivo').mockResolvedValue({
      ...modeloExistente,
      id: 'mod-2',
      cultura: 'Manga',
      variedade: 'Tommy',
    });
    const editarSpy = vi.spyOn(canteiroService, 'updateModeloCultivo').mockResolvedValue({
      ...modeloExistente,
      variedade: 'Pedro Sato',
    });

    render(
      <MemoryRouter>
        <ModelosCulturasFruticulturaPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Goiaba')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /novo modelo/i }));
    fireEvent.click(screen.getByRole('button', { name: /salvar modelo/i }));
    expect(screen.getByText(/informe o nome da cultura frutífera/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/cultura frutífera/i), { target: { value: 'Manga' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar modelo/i }));
    await waitFor(() => expect(criarSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Manga')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /editar modelo goiaba/i }));
    fireEvent.change(screen.getByLabelText(/variedade/i), { target: { value: 'Pedro Sato' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar modelo/i }));
    await waitFor(() => expect(editarSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/variedade: pedro sato/i)).toBeInTheDocument();
  });

  it('deve exibir erro da API e permitir tentar novamente', async () => {
    const spy = vi
      .spyOn(canteiroService, 'getModelosCultivo')
      .mockRejectedValueOnce(new ApiError('Erro ao consultar.', 500))
      .mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <ModelosCulturasFruticulturaPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/não foi possível carregar os modelos/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByText(/nenhum modelo de cultura cadastrado/i)).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('SEGURANÇA: deve bloquear acesso se usuário não for PROFESSOR de Fruticultura', () => {
    const spy = vi.spyOn(canteiroService, 'getModelosCultivo').mockResolvedValue([]);
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        token: 'token-admin',
        nome: 'Admin',
        email: 'admin@exemplo.edu',
        role: 'ADMIN',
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
        <ModelosCulturasFruticulturaPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});
