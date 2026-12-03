package com.gestao.uep.domain.turma.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CriarTurmaDTO(@NotBlank @Size(max = 120) String nome,
                            @NotBlank @Size(max = 20) String anoSemestre) { }
