package com.gestao.uep.services;

import com.gestao.uep.domain.auditoria.EventoAuditoria;
import com.gestao.uep.domain.usuario.ConviteProfessor;
import com.gestao.uep.domain.usuario.ConviteProfessorRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Service
public class ConviteProfessorService {

    private static final Logger log = LoggerFactory.getLogger(ConviteProfessorService.class);

    private final ConviteProfessorRepository convites;
    private final UsuarioRepository usuarios;
    private final PasswordEncoder passwordEncoder;
    private final EmailVerificationTokenService verificationTokenService;
    private final EmailService emailService;
    private final AuditoriaService auditoria;
    private final TaskExecutor auditResultExecutor;

    public ConviteProfessorService(
            ConviteProfessorRepository convites,
            UsuarioRepository usuarios,
            PasswordEncoder passwordEncoder,
            EmailVerificationTokenService verificationTokenService,
            EmailService emailService,
            AuditoriaService auditoria,
            @Qualifier("auditResultExecutor") TaskExecutor auditResultExecutor
    ) {
        this.convites = convites;
        this.usuarios = usuarios;
        this.passwordEncoder = passwordEncoder;
        this.verificationTokenService = verificationTokenService;
        this.emailService = emailService;
        this.auditoria = auditoria;
        this.auditResultExecutor = auditResultExecutor;
    }

    public boolean convitePendente(Usuario usuario) {
        return podeAceitarConvite(usuario)
                && convites.existsByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(usuario);
    }

    /**
     * Use na transação que cria a conta ou bloqueia uma conta existente para reemissão.
     * Consulte o resultado do envio após o commit dessa transação.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public EnvioEmail enviarConvite(Usuario usuario, Usuario administrador, boolean reenvio) {
        if (!podeAceitarConvite(usuario)) {
            throw new IllegalArgumentException("A conta não pode receber um convite");
        }

        Instant agora = Instant.now();
        var anteriores = convites.findByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(usuario);
        anteriores.forEach(convite -> convite.invalidar(agora));
        convites.flush();

        String token = TokenEmail.gerar();
        convites.save(new ConviteProfessor(
                usuario, TokenEmail.hash(token), agora, agora.plus(TokenEmail.VALIDADE_CONVITE)));

        String email = usuario.getEmail();
        String acao = reenvio ? "professor.convite.reenvio.solicitado" : "professor.convite.emitido";
        EventoAuditoria solicitacao = auditoria.registrar(administrador, acao, "professor", usuario.getId().toString(),
                Map.of("convitePendente", !anteriores.isEmpty()), Map.of("convitePendente", true), "SOLICITADO");
        return enviarAposCommit(solicitacao, "professor.convite.envio",
                () -> emailService.enviarConviteProfessor(email, token));
    }

    /** Use na transação que bloqueia o professor e atualiza seu endereço. */
    @Transactional(propagation = Propagation.MANDATORY)
    public EnvioEmail enviarConfirmacaoDeNovoEmail(Usuario usuario, Usuario administrador) {
        if (usuario.getRole() != UsuarioRole.PROFESSOR || usuario.isEmailVerificado() || convitePendente(usuario)) {
            throw new IllegalArgumentException("A conta não pode receber confirmação de novo e-mail");
        }

        usuario.exigirConfirmacaoDoNovoEmail();
        String token = verificationTokenService.emitir(usuario);
        String email = usuario.getEmail();
        EventoAuditoria solicitacao = auditoria.registrar(administrador, "professor.confirmacao.solicitada",
                "professor", usuario.getId().toString(), null, null, "SOLICITADO");
        return enviarAposCommit(solicitacao, "professor.confirmacao.envio",
                () -> emailService.enviarConfirmacao(email, token));
    }

    @Transactional
    public void aceitar(String token, String senha) {
        if (senha.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("A senha deve ter no máximo 72 bytes em UTF-8");
        }

        String hash = TokenEmail.hash(token);
        UUID usuarioId = convites.findUsuarioIdByTokenHash(hash)
                .orElseThrow(ConviteProfessorService::conviteInvalido);

        // O mesmo bloqueio usado na reemissão protege a leitura e o consumo do convite.
        Usuario usuario = usuarios.findByIdForUpdate(usuarioId);
        if (usuario == null || !podeAceitarConvite(usuario)) {
            throw conviteInvalido();
        }

        ConviteProfessor convite = convites.findByTokenHash(hash)
                .orElseThrow(ConviteProfessorService::conviteInvalido);
        Instant agora = Instant.now();
        if (!convite.estaAtivo(agora)) {
            throw conviteInvalido();
        }

        Map<String, Object> antes = estadoDoAceite(usuario, true);
        usuario.alterarSenha(passwordEncoder.encode(senha));
        usuario.confirmarEmail();
        usuario.ativar();
        convite.marcarComoUsado(agora);
        auditoria.registrar(usuario, "professor.convite.aceito", "professor", usuario.getId().toString(),
                antes, estadoDoAceite(usuario, false), "SUCESSO");
    }

    private static Map<String, Object> estadoDoAceite(Usuario usuario, boolean convitePendente) {
        return Map.of(
                "ativo", usuario.isAtivo(),
                "verificado", usuario.isEmailVerificado(),
                "convitePendente", convitePendente
        );
    }

    private static boolean podeAceitarConvite(Usuario usuario) {
        return usuario.getRole() == UsuarioRole.PROFESSOR
                && !usuario.isAtivo()
                && !usuario.isEmailVerificado()
                && !usuario.isConfirmacaoNovoEmailPendente();
    }

    private static IllegalArgumentException conviteInvalido() {
        return new IllegalArgumentException("Convite inválido ou expirado");
    }

    private EnvioEmail enviarAposCommit(EventoAuditoria solicitacao, String acao, Runnable enviar) {
        EnvioEmail resultado = new EnvioEmail();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    enviar.run();
                    resultado.enviado = true;
                } catch (MailException exception) {
                    // O reenvio pode emitir um novo token.
                }
                boolean envioConcluido = resultado.enviado;
                try {
                    auditResultExecutor.execute(() -> registrarResultadoEnvio(solicitacao, acao, envioConcluido));
                } catch (TaskRejectedException falhaAgendamento) {
                    log.atError().addKeyValue("requestId", solicitacao.getRequestId())
                            .addKeyValue("action", acao).log("Falha ao agendar resultado de envio");
                }
            }
        });
        return resultado;
    }

    private void registrarResultadoEnvio(EventoAuditoria solicitacao, String acao, boolean enviado) {
        try {
            auditoria.registrarResultadoEnvio(solicitacao, acao, enviado);
        } catch (RuntimeException falhaAuditoria) {
            // A operação já foi confirmada. Evite expor dados do transporte ou induzir um novo envio.
            log.atError().addKeyValue("requestId", solicitacao.getRequestId())
                    .addKeyValue("action", acao).log("Falha ao gravar resultado de envio");
        }
    }

    public static final class EnvioEmail {
        private boolean enviado;

        private EnvioEmail() {
        }

        public boolean foiEnviado() {
            return enviado;
        }
    }
}
