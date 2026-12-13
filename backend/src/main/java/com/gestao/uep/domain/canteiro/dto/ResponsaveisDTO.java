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
    /** Compatibilidade com clientes antigos; a versão deve ser validada pelo serviço. */
    public ResponsaveisDTO(List<UUID> alunoIds) {
        this(alunoIds, 0L, false);
    }
}
