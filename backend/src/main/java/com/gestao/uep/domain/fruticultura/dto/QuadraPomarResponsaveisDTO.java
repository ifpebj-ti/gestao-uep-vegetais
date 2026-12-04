package com.gestao.uep.domain.fruticultura.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

public record QuadraPomarResponsaveisDTO(
        @NotNull @Size(max = 100) List<@NotNull UUID> alunoIds
) {
}
