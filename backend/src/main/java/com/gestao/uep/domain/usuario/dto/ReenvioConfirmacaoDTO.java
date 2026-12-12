package com.gestao.uep.domain.usuario.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReenvioConfirmacaoDTO(
        @NotBlank(message = "O e-mail e obrigatorio")
        @Email(message = "Formato de e-mail invalido")
        @Size(max = 254, message = "O e-mail deve ter no máximo 254 caracteres")
        String email
) {
}
