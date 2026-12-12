package com.gestao.uep.services;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;

final class TokenEmail {

    static final Duration VALIDADE_CONFIRMAR_EMAIL = Duration.ofHours(1);
    static final Duration VALIDADE_CONVITE = Duration.ofHours(24);
    private static final String PREFIXO_CONFIRMAR_EMAIL = "ce2_";

    private static final SecureRandom RANDOM = new SecureRandom();

    private TokenEmail() {
    }

    static String gerar() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String gerarConfirmacao() {
        return PREFIXO_CONFIRMAR_EMAIL + gerar();
    }

    static boolean ehLegadoConfirmacao(String token) {
        return token != null && !token.isBlank() && !token.startsWith(PREFIXO_CONFIRMAR_EMAIL);
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Algoritmo de hash indisponivel", exception);
        }
    }
}
