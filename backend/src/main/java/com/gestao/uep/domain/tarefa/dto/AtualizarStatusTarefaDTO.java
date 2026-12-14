package com.gestao.uep.domain.tarefa.dto;

import jakarta.validation.constraints.NotNull;

public record AtualizarStatusTarefaDTO(
        @NotNull(message = "Informe se a tarefa foi concluída")
        Boolean concluida
) {
}
