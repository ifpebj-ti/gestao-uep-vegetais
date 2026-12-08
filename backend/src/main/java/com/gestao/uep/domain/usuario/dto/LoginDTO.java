package com.gestao.uep.domain.usuario.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * DTO para requisição de login.
 */
public record LoginDTO(

        @NotBlank(message = "O e-mail é obrigatório")
        @Email(message = "Formato de e-mail inválido")
        @Size(max = 254, message = "E-mail inválido")
        String email,

        @NotBlank(message = "A senha é obrigatória")
        @Size(max = 256, message = "Credenciais inválidas")
        String senha
) {
}
