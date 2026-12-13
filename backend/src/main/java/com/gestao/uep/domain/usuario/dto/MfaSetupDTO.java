package com.gestao.uep.domain.usuario.dto;

public record MfaSetupDTO(String secret, String provisioningUri, String qrCodeSvg) {
}
