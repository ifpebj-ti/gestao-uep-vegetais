package com.gestao.uep.infra.security;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Pure validation rules for production-only secrets. */
final class ProductionSecretsValidator {

    private static final String JWT_MESSAGE =
            "JWT_SECRET deve ter pelo menos 32 bytes e nao pode ser um valor de exemplo";
    private static final String DATABASE_MESSAGE =
            "DB_PASS deve ter pelo menos 24 bytes e nao pode ser um valor de exemplo";
    private static final String[] WEAK_FRAGMENTS = {
            "sua_chave", "sua_senha", "troque-por", "changeme", "change-me",
            "postgres", "password", "qwerty", "123456", "abcdef"
    };

    private ProductionSecretsValidator() { }

    static void validarJwtSecret(String secret) {
        validar(secret, 32, JWT_MESSAGE);
    }

    static void validarDatabasePassword(String secret) {
        validar(secret, 24, DATABASE_MESSAGE);
    }

    private static void validar(String secret, int minBytes, String message) {
        if (secret == null) {
            throw new IllegalStateException(message);
        }
        String normalized = secret.trim().toLowerCase(Locale.ROOT);
        long distinctCharacters = normalized.chars().distinct().count();
        boolean containsWeakFragment = java.util.Arrays.stream(WEAK_FRAGMENTS).anyMatch(normalized::contains);
        if (!secret.equals(secret.trim())
                || secret.getBytes(StandardCharsets.UTF_8).length < minBytes
                || normalized.isBlank()
                || containsWeakFragment
                || distinctCharacters < 8) {
            throw new IllegalStateException(message);
        }
    }
}
