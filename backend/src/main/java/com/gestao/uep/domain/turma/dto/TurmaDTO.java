package com.gestao.uep.domain.turma.dto;

import com.gestao.uep.domain.turma.Turma;

import java.time.Instant;
import java.util.UUID;

public record TurmaDTO(UUID id, String codigo, String nome, UUID professorId, String professorNome,
                       String uep, String anoSemestre, int quantidadeAlunos, Instant criadaEm) {
    public static TurmaDTO from(Turma turma) {
        return new TurmaDTO(turma.getId(), turma.getCodigo(), turma.getNome(), turma.getProfessor().getId(),
                turma.getProfessor().getNome(), turma.getUep(), turma.getAnoSemestre(),
                turma.getAlunos().size(), turma.getCriadaEm());
    }
}
