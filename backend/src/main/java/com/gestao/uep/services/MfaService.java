package com.gestao.uep.services;

import com.gestao.uep.domain.usuario.MfaLoginChallenge;
import com.gestao.uep.domain.usuario.MfaLoginChallengeRepository;
import com.gestao.uep.domain.usuario.MfaRecoveryCode;
import com.gestao.uep.domain.usuario.MfaRecoveryCodeRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.dto.MfaChallengeDTO;
import com.gestao.uep.domain.usuario.dto.MfaSetupDTO;
import com.gestao.uep.domain.usuario.dto.MfaStatusDTO;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.OptionalLong;
import java.util.UUID;

@Service
public class MfaService {

    private static final int DURACAO_DESAFIO_SEGUNDOS = 300;
    private static final int QUANTIDADE_CODIGOS_RECUPERACAO = 10;
    private static final String ALFABETO_RECUPERACAO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UsuarioRepository usuarioRepository;
    private final MfaRecoveryCodeRepository recoveryCodeRepository;
    private final MfaLoginChallengeRepository loginChallengeRepository;
    private final PasswordEncoder passwordEncoder;
    private final TotpService totpService;
    private final SecretEncryptionService encryptionService;
    private final QrCodeSvgService qrCodeSvgService;

    public MfaService(
            UsuarioRepository usuarioRepository,
            MfaRecoveryCodeRepository recoveryCodeRepository,
            MfaLoginChallengeRepository loginChallengeRepository,
            PasswordEncoder passwordEncoder,
            TotpService totpService,
            SecretEncryptionService encryptionService,
            QrCodeSvgService qrCodeSvgService
    ) {
        this.usuarioRepository = usuarioRepository;
        this.recoveryCodeRepository = recoveryCodeRepository;
        this.loginChallengeRepository = loginChallengeRepository;
        this.passwordEncoder = passwordEncoder;
        this.totpService = totpService;
        this.encryptionService = encryptionService;
        this.qrCodeSvgService = qrCodeSvgService;
    }

    @Transactional(readOnly = true)
    public MfaStatusDTO status(UUID usuarioId) {
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new IllegalArgumentException("Usuário não encontrado"));
        return new MfaStatusDTO(usuario.isMfaEnabled());
    }

    @Transactional
    public MfaSetupDTO iniciarConfiguracao(UUID usuarioId) {
        Usuario usuario = carregarUsuarioBloqueado(usuarioId);
        if (usuario.isMfaEnabled()) {
            throw new IllegalStateException("A autenticação em dois fatores já está ativa");
        }
        String segredo = totpService.gerarSegredo();
        usuario.guardarSegredoMfa(encryptionService.cifrar(segredo));
        String uri = totpService.uriProvisionamento(usuario.getEmail(), segredo);
        return new MfaSetupDTO(segredo, uri, qrCodeSvgService.gerar(uri));
    }

    @Transactional
    public List<String> ativar(UUID usuarioId, String codigo) {
        Usuario usuario = carregarUsuarioBloqueado(usuarioId);
        if (usuario.isMfaEnabled() || usuario.getMfaSecretEncrypted() == null) {
            throw new IllegalStateException("Inicie a configuração MFA antes de ativá-la");
        }
        String segredo = encryptionService.decifrar(usuario.getMfaSecretEncrypted());
        OptionalLong passoValidado = totpService.passoValido(segredo, codigo);
        if (passoValidado.isEmpty()) {
            throw new IllegalArgumentException("Código autenticador inválido");
        }

        usuario.ativarMfa(passoValidado.getAsLong());
        recoveryCodeRepository.deleteAllByUsuarioId(usuarioId);
        List<String> codigos = new ArrayList<>(QUANTIDADE_CODIGOS_RECUPERACAO);
        for (int i = 0; i < QUANTIDADE_CODIGOS_RECUPERACAO; i++) {
            String codigoRecuperacao = gerarCodigoRecuperacao();
            codigos.add(codigoRecuperacao);
            recoveryCodeRepository.save(new MfaRecoveryCode(
                    usuario,
                    passwordEncoder.encode(codigoRecuperacao.replace("-", ""))
            ));
        }
        return List.copyOf(codigos);
    }

    @Transactional
    public void desativar(UUID usuarioId, String codigo) {
        Usuario usuario = carregarUsuarioBloqueado(usuarioId);
        if (!usuario.isMfaEnabled()) {
            throw new IllegalStateException("A autenticação em dois fatores não está ativa");
        }
        if (!validarFatorEAtualizar(usuario, codigo)) {
            throw new IllegalArgumentException("Código autenticador ou de recuperação inválido");
        }
        recoveryCodeRepository.deleteAllByUsuarioId(usuarioId);
        usuario.desativarMfa();
    }

    @Transactional
    public MfaChallengeDTO criarDesafio(Usuario usuario) {
        Usuario usuarioPersistido = carregarUsuarioBloqueado(usuario.getId());
        if (!usuarioPersistido.isEnabled() || !usuarioPersistido.isMfaEnabled()) {
            throw new IllegalStateException("A conta não está habilitada para um desafio MFA");
        }
        Instant agora = Instant.now();
        loginChallengeRepository.deleteAllByExpiraEmBeforeOrConsumidoEmBefore(
                agora.minus(1, ChronoUnit.DAYS), agora.minus(1, ChronoUnit.DAYS)
        );
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String desafio = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        loginChallengeRepository.save(new MfaLoginChallenge(
                usuarioPersistido,
                sha256(desafio),
                agora.plusSeconds(DURACAO_DESAFIO_SEGUNDOS)
        ));
        return new MfaChallengeDTO(true, desafio, DURACAO_DESAFIO_SEGUNDOS);
    }

    @Transactional
    public Usuario verificarDesafio(String desafio, String codigo) {
        if (desafio == null || desafio.isBlank() || codigo == null || codigo.isBlank()) {
            return null;
        }
        MfaLoginChallenge loginChallenge = loginChallengeRepository
                .findAtivoForUpdate(sha256(desafio), Instant.now())
                .orElse(null);
        if (loginChallenge == null) {
            return null;
        }

        Usuario usuario = usuarioRepository.findByIdForUpdate(loginChallenge.getUsuario().getId());
        if (usuario == null || !usuario.isEnabled() || !usuario.isMfaEnabled()
                || !validarFatorEAtualizar(usuario, codigo)) {
            loginChallenge.registrarTentativaInvalida();
            return null;
        }
        loginChallenge.consumir();
        return usuario;
    }

    private boolean validarFatorEAtualizar(Usuario usuario, String codigo) {
        String codigoNormalizado = codigo.trim();
        String segredoCifrado = usuario.getMfaSecretEncrypted();
        if (segredoCifrado != null && codigoNormalizado.matches("\\d{6}")) {
            OptionalLong passo = totpService.passoValido(encryptionService.decifrar(segredoCifrado), codigoNormalizado);
            if (passo.isPresent()
                    && (usuario.getMfaLastTotpStep() == null || passo.getAsLong() > usuario.getMfaLastTotpStep())) {
                usuario.atualizarUltimoPassoMfa(passo.getAsLong());
                return true;
            }
        }
        return consumirCodigoRecuperacao(usuario, codigoNormalizado);
    }

    private boolean consumirCodigoRecuperacao(Usuario usuario, String codigo) {
        String normalizado = codigo.toUpperCase(java.util.Locale.ROOT).replace("-", "").replace(" ", "");
        if (!normalizado.matches("[A-Z2-9]{16}")) {
            return false;
        }
        for (MfaRecoveryCode recoveryCode : recoveryCodeRepository.findUnusedByUsuarioIdForUpdate(usuario.getId())) {
            if (passwordEncoder.matches(normalizado, recoveryCode.getCodigoHash())) {
                recoveryCode.marcarUsado();
                return true;
            }
        }
        return false;
    }

    private String gerarCodigoRecuperacao() {
        StringBuilder codigo = new StringBuilder(19);
        for (int i = 0; i < 16; i++) {
            if (i > 0 && i % 4 == 0) {
                codigo.append('-');
            }
            codigo.append(ALFABETO_RECUPERACAO.charAt(RANDOM.nextInt(ALFABETO_RECUPERACAO.length())));
        }
        return codigo.toString();
    }

    private Usuario carregarUsuarioBloqueado(UUID usuarioId) {
        Usuario usuario = usuarioRepository.findByIdForUpdate(usuarioId);
        if (usuario == null) {
            throw new IllegalArgumentException("Usuário não encontrado");
        }
        return usuario;
    }

    private String sha256(String valor) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(valor.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException("SHA-256 indisponível", exception);
        }
    }
}
