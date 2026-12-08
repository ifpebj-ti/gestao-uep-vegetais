package com.gestao.uep.domain.usuario.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * ID token emitido pelo Google Identity Services para autenticar no backend.
 */
public record GoogleLoginDTO(
        @NotBlank(message = "A credencial Google e obrigatoria") @Size(max = 8192) String credential
) {
}
