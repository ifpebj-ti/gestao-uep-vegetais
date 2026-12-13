package com.gestao.uep.domain.usuario.dto;

public record MfaChallengeDTO(boolean mfaRequired, String challengeToken, int expiresInSeconds)
        implements RespostaAutenticacaoDTO {
}
