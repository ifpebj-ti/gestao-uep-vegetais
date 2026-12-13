import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlunoColheitaFruticulturaPage } from './AlunoColheitaFruticulturaPage';
import * as AuthContextModule from '../../../../contexts/AuthContext';
import { fruticulturaService } from '../../../../services/fruticulturaService';

describe('AlunoColheitaFruticulturaPage', () => {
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
      <MemoryRouter initialEntries={['/fruticultura/aluno/colheita']}>
        <AlunoColheitaFruticulturaPage />
      </MemoryRouter>
    );

  it('lista registros de colheita das quadras vinculadas e permite registrar nova colheita', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([
      {
        id: 'goiaba-1',
        codigo: 'GO1',
        nome: 'Quadra Goiaba',
        uep: 'fruticultura',
        tipo: 'fruteira',
        tipoFruteira: 'goiaba',
        culturas: ['Goiaba'],
        origemXPx: 10,
        origemYPx: 10,
        colunas: 4,
        linhas: 2,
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
    vi.spyOn(fruticulturaService, 'listarManejos').mockResolvedValue([
      {
        id: 'm-col-1',
        quadraId: 'goiaba-1',
        tipo: 'colheita',
        descricao: 'Colheita inicial 12 kg',
        realizadoEm: '2026-10-01T10:00:00Z',
        situacao: 'concluido',
        responsavelId: 'a-1',
        responsavelNome: 'Discente Fruticultura',
      },
      {
        id: 'm-poda-1',
        quadraId: 'goiaba-1',
        tipo: 'poda',
        descricao: 'Poda ignorada nesta tela',
        realizadoEm: '2026-10-02T10:00:00Z',
        situacao: 'concluido',
        responsavelId: 'a-1',
        responsavelNome: 'Discente Fruticultura',
      },
    ]);
    const criarSpy = vi.spyOn(fruticulturaService, 'criarManejo').mockResolvedValue({
      id: 'm-col-2',
      quadraId: 'goiaba-1',
      tipo: 'colheita',
      descricao:
        'Quantidade: 20,5 kg | Destino: Refeitório Estudantil IFPE | Obs: Goiaba madura',
      realizadoEm: '2026-10-03T10:00:00Z',
      situacao: 'concluido',
      responsavelId: 'a-1',
      responsavelNome: 'Discente Fruticultura',
    });

    renderPage();

    expect(await screen.findByText('Colheita inicial 12 kg')).toBeInTheDocument();
    expect(screen.queryByText('Poda ignorada nesta tela')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /registrar colheita/i }));
    fireEvent.change(screen.getByLabelText(/quantidade colhida \(kg\)/i), {
      target: { value: '20.5' },
    });
    fireEvent.change(screen.getByLabelText(/destinação da colheita/i), {
      target: { value: 'Refeitório Estudantil IFPE' },
    });
    fireEvent.change(screen.getByLabelText(/observações \(opcional\)/i), {
      target: { value: 'Goiaba madura' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar colheita/i }));

    await waitFor(() => {
      expect(criarSpy).toHaveBeenCalledWith(
        'goiaba-1',
        expect.objectContaining({
          tipo: 'colheita',
          descricao:
            'Quantidade: 20,5 kg | Destino: Refeitório Estudantil IFPE | Obs: Goiaba madura',
        })
      );
    });
    expect(
      await screen.findByText(/Quantidade: 20,5 kg \| Destino: Refeitório Estudantil IFPE/i)
    ).toBeInTheDocument();

    const removerSpy = vi.spyOn(fruticulturaService, 'removerManejo').mockResolvedValue();
    const botoesApagar = screen.getAllByRole('button', { name: /apagar registro de colheita/i });
    fireEvent.click(botoesApagar[0]);
    fireEvent.click(screen.getByRole('button', { name: /^confirmar$/i }));

    await waitFor(() => {
      expect(removerSpy).toHaveBeenCalledWith('m-col-2');
    });
    expect(
      screen.queryByText(/Quantidade: 20,5 kg \| Destino: Refeitório Estudantil IFPE/i)
    ).not.toBeInTheDocument();
  });

  it('exibe estado vazio quando aluno não possui quadras vinculadas', async () => {
    vi.spyOn(fruticulturaService, 'listarQuadras').mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText(/nenhum registro de colheita encontrado/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /registrar colheita/i })).not.toBeInTheDocument();
  });

  it('bloqueia acesso de professor na rota do aluno', () => {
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

    renderPage();
    expect(screen.getByText('Permissão Insuficiente')).toBeInTheDocument();
  });
});
