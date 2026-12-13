package com.gestao.uep.services;

import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Arrays;
import java.util.Locale;
import java.util.OptionalLong;

/** Implementa TOTP interoperável com aplicativos autenticadores conforme RFC 6238. */
@Service
public class TotpService {

    private static final String ALFABETO_BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private static final long PASSO_SEGUNDOS = 30;
    private static final int DIGITOS = 6;
    private static final SecureRandom RANDOM = new SecureRandom();

    public String gerarSegredo() {
        byte[] segredo = new byte[20];
        RANDOM.nextBytes(segredo);
        return codificarBase32(segredo);
    }

    public OptionalLong passoValido(String segredoBase32, String codigo) {
        if (codigo == null || !codigo.matches("\\d{" + DIGITOS + "}")) {
            return OptionalLong.empty();
        }
        byte[] segredo = decodificarBase32(segredoBase32);
        long passoAtual = Instant.now().getEpochSecond() / PASSO_SEGUNDOS;
        byte[] recebido = codigo.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        for (long passo = Math.max(0, passoAtual - 1); passo <= passoAtual + 1; passo++) {
            byte[] esperado = codigoParaPasso(segredo, passo).getBytes(java.nio.charset.StandardCharsets.US_ASCII);
            if (MessageDigest.isEqual(esperado, recebido)) {
                return OptionalLong.of(passo);
            }
        }
        return OptionalLong.empty();
    }

    public String uriProvisionamento(String email, String segredoBase32) {
        String issuer = "Terrarium";
        String label = issuer + ":" + email;
        return "otpauth://totp/" + codificarUri(label)
                + "?secret=" + segredoBase32
                + "&issuer=" + codificarUri(issuer)
                + "&algorithm=SHA1&digits=" + DIGITOS + "&period=" + PASSO_SEGUNDOS;
    }

    private String codigoParaPasso(byte[] segredo, long passo) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(segredo, "HmacSHA1"));
            byte[] hmac = mac.doFinal(ByteBuffer.allocate(Long.BYTES).putLong(passo).array());
            int offset = hmac[hmac.length - 1] & 0x0f;
            int binario = ((hmac[offset] & 0x7f) << 24)
                    | ((hmac[offset + 1] & 0xff) << 16)
                    | ((hmac[offset + 2] & 0xff) << 8)
                    | (hmac[offset + 3] & 0xff);
            int modulo = (int) Math.pow(10, DIGITOS);
            return String.format(Locale.ROOT, "%0" + DIGITOS + "d", binario % modulo);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("HMAC-SHA1 indisponível", exception);
        }
    }

    private String codificarBase32(byte[] bytes) {
        StringBuilder resultado = new StringBuilder((bytes.length * 8 + 4) / 5);
        int buffer = 0;
        int bits = 0;
        for (byte value : bytes) {
            buffer = (buffer << 8) | (value & 0xff);
            bits += 8;
            while (bits >= 5) {
                resultado.append(ALFABETO_BASE32.charAt((buffer >> (bits - 5)) & 0x1f));
                bits -= 5;
            }
        }
        if (bits > 0) {
            resultado.append(ALFABETO_BASE32.charAt((buffer << (5 - bits)) & 0x1f));
        }
        return resultado.toString();
    }

    private byte[] decodificarBase32(String valor) {
        if (valor == null || valor.isBlank()) {
            throw new IllegalArgumentException("Segredo TOTP ausente");
        }
        String normalizado = valor.replace("=", "").toUpperCase(Locale.ROOT);
        byte[] buffer = new byte[(normalizado.length() * 5) / 8];
        int bufferIndex = 0;
        int acumulado = 0;
        int bits = 0;
        for (char caractere : normalizado.toCharArray()) {
            int valorBase32 = ALFABETO_BASE32.indexOf(caractere);
            if (valorBase32 < 0) {
                throw new IllegalArgumentException("Segredo TOTP inválido");
            }
            acumulado = (acumulado << 5) | valorBase32;
            bits += 5;
            if (bits >= 8) {
                buffer[bufferIndex++] = (byte) ((acumulado >> (bits - 8)) & 0xff);
                bits -= 8;
            }
        }
        return Arrays.copyOf(buffer, bufferIndex);
    }

    private String codificarUri(String valor) {
        return java.net.URLEncoder.encode(valor, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20");
    }
}
