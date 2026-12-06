package com.gestao.uep.domain.turma.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record EntrarTurmaDTO(@NotBlank @Pattern(regexp = "[A-Za-z0-9]{8}") String codigo) { }
