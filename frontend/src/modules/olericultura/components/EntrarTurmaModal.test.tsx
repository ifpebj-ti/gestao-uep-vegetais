import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EntrarTurmaModal } from './EntrarTurmaModal';
import { turmaService, Turma } from '../../../services/turmaService';
import { ApiError } from '../../../services/apiClient';

const turmaResposta: Turma = {
  id: 'turma-uuid-99',
  codigo: 'AB12CD34',
  nome: 'Olericultura Integrada',
  professorId: 'prof-uuid-1',
  professorNome: 'Docente UEP',
  uep: 'olericultura',
  anoSemestre: '2026.2',
  quantidadeAlunos: 12,
  criadaEm: '2026-12-08T10:00:00Z',
};

describe('EntrarTurmaModal - Ingresso em Turma via API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('não deve renderizar quando isOpen for false', () => {
    render(<EntrarTurmaModal isOpen={false} onSuccess={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deve validar código vazio e código fora do padrão de 8 caracteres antes de chamar a API', async () => {
    const entrarSpy = vi.spyOn(turmaService, 'entrarPorCodigo');
    render(<EntrarTurmaModal isOpen={true} onSuccess={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /digite o código da turma fornecido pelo professor/i
    );

    fireEvent.change(screen.getByLabelText(/código da turma/i), {
      target: { value: 'ab-12!' },
    });
    expect((screen.getByLabelText(/código da turma/i) as HTMLInputElement).value).toBe('AB12');

    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/exatamente 8 letras ou números/i);
    expect(entrarSpy).not.toHaveBeenCalled();
  });

  it('deve tratar erros HTTP 404, 403, 422, 500 e erro genérico de rede', async () => {
    const entrarSpy = vi
      .spyOn(turmaService, 'entrarPorCodigo')
      .mockRejectedValueOnce(new ApiError('Não encontrada', 404))
      .mockRejectedValueOnce(new ApiError('Sem permissão', 403))
      .mockRejectedValueOnce(new ApiError('', 422))
      .mockRejectedValueOnce(new ApiError('Erro interno do servidor', 500))
      .mockRejectedValueOnce('falha desconhecida');

    render(<EntrarTurmaModal isOpen={true} onSuccess={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/código da turma/i), {
      target: { value: 'AB12CD34' },
    });

    const btn = screen.getByRole('button', { name: /entrar na turma/i });

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/não encontrado ou expirado/i);

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/não tem permissão/i);

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/código de turma inválido/i);

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/erro interno do servidor/i);

    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/falha ao vincular com a turma/i);
    expect(entrarSpy).toHaveBeenCalledTimes(5);
  });

  it('deve exibir confirmação, chamar onSuccess após delay e acionar onClose ao cancelar', async () => {
    const onSuccess = vi.fn();
    const onClose = vi.fn();
    vi.spyOn(turmaService, 'entrarPorCodigo').mockResolvedValue(turmaResposta);

    render(<EntrarTurmaModal isOpen={true} onSuccess={onSuccess} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: /cancelar/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText(/código da turma/i), {
      target: { value: 'AB12CD34' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar na turma/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      /turma olericultura integrada vinculada com sucesso/i
    );

    await waitFor(
      () => {
        expect(onSuccess).toHaveBeenCalledWith(turmaResposta);
      },
      { timeout: 1500 }
    );
  });
});
