package com.gestao.uep.domain.tarefa.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CriarTarefaAlunoDTO(
        @NotBlank(message = "Informe o canteiro da tarefa")
        @Size(max = 64, message = "Identificador de canteiro inválido")
        String canteiroId,

        @NotBlank(message = "Informe o título da tarefa")
        @Size(max = 160, message = "O título da tarefa deve ter no máximo 160 caracteres")
        String titulo,

        @Size(max = 1000, message = "A descrição deve ter no máximo 1000 caracteres")
        String descricao,

        @NotBlank(message = "Informe o tipo de manejo da tarefa")
        @Size(max = 24, message = "Tipo de tarefa inválido")
        String tipo,

        @Size(max = 20, message = "Data limite inválida")
        String dataLimite
) {
}
