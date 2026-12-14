package com.gestao.uep.domain.tarefa.dto;

import com.gestao.uep.domain.tarefa.TarefaAluno;

import java.time.Instant;
import java.util.UUID;

public record TarefaAlunoDTO(
        UUID id,
        String canteiroId,
        UUID turmaId,
        String alunoEmail,
        String alunoNome,
        String titulo,
        String descricao,
        String tipo,
        String dataLimite,
        boolean concluida,
        Instant concluidaEm,
        boolean vistoProfessor,
        String vistoPor,
        Instant criadaEm
) {
    public static TarefaAlunoDTO from(TarefaAluno tarefa) {
        return new TarefaAlunoDTO(
                tarefa.getId(),
                tarefa.getCanteiro().getId(),
                tarefa.getTurma() != null ? tarefa.getTurma().getId() : null,
                tarefa.getAluno().getEmail(),
                tarefa.getAluno().getNome(),
                tarefa.getTitulo(),
                tarefa.getDescricao(),
                tarefa.getTipo(),
                tarefa.getDataLimite(),
                tarefa.isConcluida(),
                tarefa.getConcluidaEm(),
                tarefa.isVistoProfessor(),
                tarefa.getVistoPorNome(),
                tarefa.getCriadaEm()
        );
    }
}
