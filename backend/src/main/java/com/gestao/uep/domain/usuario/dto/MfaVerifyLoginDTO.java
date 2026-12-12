package com.gestao.uep.domain.usuario.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MfaVerifyLoginDTO(
        @NotBlank @Size(max = 128) String challengeToken,
        @NotBlank @Size(min = 6, max = 24) String code
) {
}
