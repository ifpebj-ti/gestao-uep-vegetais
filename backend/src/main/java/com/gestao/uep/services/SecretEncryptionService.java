package com.gestao.uep.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/** Cifra segredos persistentes com AES-GCM; o nonce aleatório acompanha cada ciphertext. */
@Service
public class SecretEncryptionService {

    private static final String ALGORITMO = "AES/GCM/NoPadding";
    private static final byte[] CONTEXTO = "gestao-uep:mfa-secret:v1".getBytes(StandardCharsets.UTF_8);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final byte[] chave;

    public SecretEncryptionService(@Value("${api.security.mfa.encryption-key}") String materialChave) {
        if (materialChave == null || materialChave.isBlank()) {
            this.chave = null;
            return;
        }
        if (materialChave.trim().length() < 32) {
            throw new IllegalStateException("A chave de cifragem MFA deve ter pelo menos 32 caracteres");
        }
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            sha256.update(CONTEXTO);
            this.chave = sha256.digest(materialChave.trim().getBytes(StandardCharsets.UTF_8));
        } catch (Exception exception) {
            throw new IllegalStateException("Não foi possível preparar a chave de cifragem MFA", exception);
        }
    }

    public String cifrar(String valor) {
        exigirChaveConfigurada();
        byte[] nonce = new byte[12];
        RANDOM.nextBytes(nonce);
        try {
            Cipher cipher = Cipher.getInstance(ALGORITMO);
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(chave, "AES"), new GCMParameterSpec(128, nonce));
            byte[] cifrado = cipher.doFinal(valor.getBytes(StandardCharsets.UTF_8));
            ByteArrayOutputStream combinado = new ByteArrayOutputStream();
            combinado.writeBytes(nonce);
            combinado.writeBytes(cifrado);
            return Base64.getUrlEncoder().withoutPadding().encodeToString(combinado.toByteArray());
        } catch (Exception exception) {
            throw new IllegalStateException("Não foi possível cifrar o segredo MFA", exception);
        }
    }

    public String decifrar(String valorCifrado) {
        exigirChaveConfigurada();
        try {
            byte[] combinado = Base64.getUrlDecoder().decode(valorCifrado);
            if (combinado.length < 12 + 16) {
                throw new IllegalArgumentException("Segredo MFA cifrado inválido");
            }
            ByteBuffer buffer = ByteBuffer.wrap(combinado);
            byte[] nonce = new byte[12];
            buffer.get(nonce);
            byte[] cifrado = new byte[buffer.remaining()];
            buffer.get(cifrado);
            Cipher cipher = Cipher.getInstance(ALGORITMO);
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(chave, "AES"), new GCMParameterSpec(128, nonce));
            return new String(cipher.doFinal(cifrado), StandardCharsets.UTF_8);
        } catch (Exception exception) {
            throw new IllegalStateException("Não foi possível decifrar o segredo MFA", exception);
        }
    }

    private void exigirChaveConfigurada() {
        if (chave == null) {
            throw new IllegalStateException("Configure MFA_ENCRYPTION_KEY antes de habilitar a autenticação em dois fatores");
        }
    }
}
