package com.gestao.uep.domain.usuario.dto;

import jakarta.validation.constraints.NotBlank;

public record ConfirmacaoEmailDTO(
        @NotBlank(message = "O token de confirmação é obrigatório")
        String token
) {
}
