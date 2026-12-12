import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  calcularPlantasDoCanteiro,
  formatarEspacamento,
  normalizarEspacamento,
  FichaCampoOlericultura,
  getValoresPadrao,
} from './FichaCampoOlericultura';
import { ModeloCultivoApi } from '../../../services/canteiroService';
import { CANTEIROS_DATA } from '../data/horticulturaData';
import { adicionarRegistroColheita } from '../data/colheitaStore';

const modeloBase: ModeloCultivoApi = {
  id: 'modelo-1',
  versao: 0,
  cultura: 'Alface',
  variedade: null,
  espacamentoLinhasM: 0.3,
  espacamentoPlantasM: 0.3,
  produtividadeKgPorPlanta: null,
  pesoMedioKgPorUnidade: 0.25,
  pesoMedioKgPorPlanta: 0.25,
  unidadeProducao: 'UNIDADE',
  fatorAproveitamento: 0.8,
  ativo: true,
};

describe('calcularPlantasDoCanteiro', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('considera o canteiro com 1 m de largura e usa o comprimento derivado da área', () => {
    expect(calcularPlantasDoCanteiro(7.2, modeloBase)).toBe(72);
  });

  it('arredonda para baixo cada dimensão para respeitar o espaçamento', () => {
    const modelo = { ...modeloBase, espacamentoLinhasM: 0.4, espacamentoPlantasM: 0.3 };
    expect(calcularPlantasDoCanteiro(1, modelo)).toBe(6);
  });

  it('não calcula plantas quando o comprimento não foi informado', () => {
    expect(calcularPlantasDoCanteiro(null, modeloBase)).toBeNull();
  });

  it('exibe o espaçamento com casas necessárias e vírgula decimal', () => {
    expect(formatarEspacamento(1, 0.7)).toBe('1 m x 0,7 m');
    expect(normalizarEspacamento('1.0000 m x 0.7000 m')).toBe('1 m x 0,7 m');
  });

  it('sincroniza a cultura e o nome cientifico ao selecionar outro modelo', () => {
    const modeloBatata: ModeloCultivoApi = {
      ...modeloBase,
      id: 'modelo-batata',
      cultura: 'Batata',
      variedade: 'Solanum tuberosum L.',
    };

    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        podeEditar
        fichaInicial={{ ...getValoresPadrao(CANTEIROS_DATA[0]), statusEntrega: 'pendente' }}
        modelosCultivo={[modeloBatata]}
        onSalvar={vi.fn()}
      />
    );

    fireEvent.change(screen.getByRole('combobox', { name: /modelo agron/i }), {
      target: { value: 'modelo-batata' },
    });

    expect(screen.getByDisplayValue('Batata')).toBeInTheDocument();
    expect(screen.getByText('(Solanum tuberosum L.)')).toBeInTheDocument();
  });

  it('calcula e apresenta a previsão em kg com base na área, espaçamento e aproveitamento', () => {
    render(
      <FichaCampoOlericultura
        canteiro={{ ...CANTEIROS_DATA[0], areaM2: 7.2 }}
        podeEditar
        fichaInicial={{ ...getValoresPadrao({ ...CANTEIROS_DATA[0], areaM2: 7.2 }), statusEntrega: 'pendente' }}
        modelosCultivo={[modeloBase]}
        onSalvar={vi.fn()}
      />
    );

    fireEvent.change(screen.getByRole('combobox', { name: /modelo agron/i }), {
      target: { value: modeloBase.id },
    });

    const secaoPrevisao = screen.getByRole('heading', { name: /previsão de colheita/i }).closest('section');
    expect(secaoPrevisao).not.toBeNull();
    expect(within(secaoPrevisao!).getByText('14,40 kg')).toBeInTheDocument();
    expect(within(secaoPrevisao!).getByText(/72/)).toBeInTheDocument();
    expect(within(secaoPrevisao!).getByText(/7,2 m²/)).toBeInTheDocument();
  });

  it('mantém apenas o traço quando não há dados suficientes para calcular a previsão', () => {
    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        podeEditar
        onSalvar={vi.fn()}
      />
    );

    const secaoPrevisao = screen.getByRole('heading', { name: /previsão de colheita/i }).closest('section');
    expect(secaoPrevisao).not.toBeNull();
    expect(within(secaoPrevisao!).getByText('—')).toBeInTheDocument();
    expect(within(secaoPrevisao!).queryByText(/Plantas estimadas:/i)).not.toBeInTheDocument();
  });

  it('usa o callback de aprovação separado quando a ficha foi entregue', async () => {
    const onAprovar = vi.fn().mockResolvedValue(undefined);
    const ficha = { ...getValoresPadrao(CANTEIROS_DATA[0]), statusEntrega: 'entregue' as const };

    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        perfil="professor"
        podeEditar
        podeAprovar
        fichaInicial={ficha}
        onSalvar={vi.fn()}
        onAprovar={onAprovar}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/comentário ou feedback/i), {
      target: { value: 'Boa condução' },
    });
    fireEvent.click(screen.getByRole('button', { name: /aprovar ficha/i }));

    await waitFor(() => expect(onAprovar).toHaveBeenCalledWith('Boa condução'));
  });

  it('usa o callback de entrega separado quando a ficha do aluno está pendente', async () => {
    const onEntregar = vi.fn().mockResolvedValue(undefined);
    const ficha = { ...getValoresPadrao(CANTEIROS_DATA[0]), statusEntrega: 'pendente' as const };

    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        perfil="aluno"
        podeEditar
        fichaInicial={ficha}
        onSalvar={vi.fn()}
        onEntregar={onEntregar}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /entregar ficha/i }));

    await waitFor(() => expect(onEntregar).toHaveBeenCalledTimes(1));
  });

  it('bloqueia edição na interface quando a ficha já está aprovada', () => {
    const ficha = {
      ...getValoresPadrao(CANTEIROS_DATA[0]),
      statusEntrega: 'aprovado' as const,
      vistoProfessor: { assinado: true, dataVisto: '2026-12-09', parecer: 'Aprovado' },
    };

    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        perfil="aluno"
        podeEditar
        fichaInicial={ficha}
        onSalvar={vi.fn()}
        onEntregar={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /salvar ficha/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /entregar ficha/i })).not.toBeInTheDocument();
  });

  it('bloqueia edição quando a ficha está entregue e permite devolução pelo professor', async () => {
    const onDevolver = vi.fn().mockResolvedValue(undefined);
    const ficha = { ...getValoresPadrao(CANTEIROS_DATA[0]), statusEntrega: 'entregue' as const };

    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        perfil="professor"
        podeEditar
        podeDevolver
        fichaInicial={ficha}
        onSalvar={vi.fn()}
        onDevolver={onDevolver}
      />
    );

    expect(screen.queryByRole('button', { name: /salvar ficha/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/justificativa para devolução/i), {
      target: { value: 'Corrigir data de plantio' },
    });
    fireEvent.click(screen.getByRole('button', { name: /devolver ficha/i }));

    await waitFor(() => expect(onDevolver).toHaveBeenCalledWith('Corrigir data de plantio'));
  });

  it('permite reabertura pelo professor quando a ficha está aprovada', async () => {
    const onReabrir = vi.fn().mockResolvedValue(undefined);
    const ficha = {
      ...getValoresPadrao(CANTEIROS_DATA[0]),
      statusEntrega: 'aprovado' as const,
      vistoProfessor: { assinado: true, dataVisto: '2026-12-09', parecer: 'Aprovado' },
    };

    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        perfil="professor"
        podeEditar
        podeReabrir
        fichaInicial={ficha}
        onSalvar={vi.fn()}
        onReabrir={onReabrir}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/justificativa para reabrir/i), {
      target: { value: 'Iniciar ciclo 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /reabrir ficha/i }));

    await waitFor(() => expect(onReabrir).toHaveBeenCalledWith('Iniciar ciclo 2'));
  });

  it('exibe ciclo atual, justificativa de devolução, justificativa de reabertura e ciclos arquivados', () => {
    const fichaDevolvida = {
      ...getValoresPadrao(CANTEIROS_DATA[0]),
      statusEntrega: 'devolvida' as const,
      cicloProducao: 2,
      justificativaDevolucao: 'Faltou informar adubação orgânica',
      dataDevolucao: '2026-12-09',
    };

    const { rerender } = render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        perfil="aluno"
        podeEditar
        fichaInicial={fichaDevolvida}
        ciclosArquivados={[
          {
            id: 'ciclo-1',
            canteiroId: 'c-01',
            cicloProducao: 1,
            cultura: 'Alface Crespa',
            grupo: 'Grupo A',
            statusEntrega: 'aprovado',
            dataEntrega: '2026-11-20',
            vistoAssinado: true,
            dataVisto: '2026-11-22',
            parecer: 'Excelente condução',
            produzidoPor: 'aluno@discente.ifpe.edu.br',
            entreguePor: 'aluno@discente.ifpe.edu.br',
            aprovadoPor: 'prof@ifpe.edu.br',
            responsaveisSnapshot: 'aluno@discente.ifpe.edu.br',
            reabertoPor: 'prof@ifpe.edu.br',
            dataReabertura: '2026-12-01',
            justificativaReabertura: 'Novo plantio de verão',
            arquivadoEm: '2026-12-01T12:00:00Z',
          },
        ]}
        onSalvar={vi.fn()}
        onEntregar={vi.fn()}
      />
    );

    expect(screen.getByLabelText(/ciclo de produção atual/i)).toHaveTextContent('Ciclo 2');
    expect(screen.getByText(/Faltou informar adubação orgânica/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /ciclos arquivados/i })).toHaveTextContent('Alface Crespa');
    expect(screen.getByRole('region', { name: /ciclos arquivados/i })).toHaveTextContent('Excelente condução');

    rerender(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        perfil="aluno"
        podeEditar
        fichaInicial={{
          ...getValoresPadrao(CANTEIROS_DATA[0]),
          statusEntrega: 'em_andamento' as const,
          cicloProducao: 2,
          justificativaReabertura: 'Novo plantio de verão',
          dataReabertura: '2026-12-01',
        }}
        onSalvar={vi.fn()}
      />
    );

    expect(screen.getByText(/Novo plantio de verão/)).toBeInTheDocument();
  });

  it('exibe a colheita única do canteiro e permite editar o peso colhido', () => {
    adicionarRegistroColheita({
      canteiroId: CANTEIROS_DATA[0].id,
      canteiroCodigo: CANTEIROS_DATA[0].codigo,
      cultura: CANTEIROS_DATA[0].cultura,
      variedade: CANTEIROS_DATA[0].variedade || '',
      turma: 'Turma Teste',
      responsavel: 'Equipe Teste',
      dataColheita: '28/10/2026',
      kgProduzidos: 24.5,
      kgPrevistos: 23.0,
      destino: 'Refeitório',
      status: 'colhido',
    });

    render(
      <FichaCampoOlericultura
        canteiro={CANTEIROS_DATA[0]}
        podeEditar
        onSalvar={vi.fn()}
      />
    );

    expect(screen.getByText(/Colheita Realizada no Canteiro \(kg\):/i)).toBeInTheDocument();
    const btnEditarColheita = screen.getByRole('button', { name: /^Editar Colheita$/i });
    expect(btnEditarColheita).toBeInTheDocument();

    fireEvent.click(btnEditarColheita);

    const inputPeso = screen.getByPlaceholderText(/Ex: 24,5/i);
    fireEvent.change(inputPeso, { target: { value: '27,3' } });

    const btnSalvarColheita = screen.getByRole('button', { name: /salvar colheita/i });
    fireEvent.click(btnSalvarColheita);

    expect(screen.getAllByText(/27,3 kg/i).length).toBeGreaterThan(0);
  });
});
