package com.gestao.uep.domain.canteiro.dto;

import java.util.List;
import java.util.UUID;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record ResponsaveisDTO(
        @NotNull @Size(max = 3) List<@NotNull UUID> alunoIds,
        @NotNull @PositiveOrZero Long versao,
        boolean confirmarRemocao
) {
}
