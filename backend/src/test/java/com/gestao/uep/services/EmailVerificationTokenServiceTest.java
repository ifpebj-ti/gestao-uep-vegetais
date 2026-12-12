package com.gestao.uep.services;

import com.gestao.uep.domain.usuario.EmailVerificationToken;
import com.gestao.uep.domain.usuario.EmailVerificationTokenRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailVerificationTokenServiceTest {

    @Mock
    private EmailVerificationTokenRepository repository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private AuditoriaService auditoria;

    @Test
    void deveEmitirTokenComPrefixoHashEValidadeDeUmaHora() {
        Usuario usuario = usuarioNaoVerificado();
        when(usuarioRepository.findByIdAndEmailForUpdate(usuario.getId(), usuario.getEmail()))
                .thenReturn(usuario);
        when(repository.findByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(usuario))
                .thenReturn(List.of());

        String token = service().emitir(usuario);

        assertThat(token).startsWith("ce2_");
        ArgumentCaptor<EmailVerificationToken> captor =
                ArgumentCaptor.forClass(EmailVerificationToken.class);
        verify(repository).save(captor.capture());

        EmailVerificationToken salvo = captor.getValue();
        assertThat(salvo.getUsuario()).isSameAs(usuario);
        assertThat(salvo.getTokenHash()).hasSize(64).isNotEqualTo(token);
        assertThat(salvo.getExpiraEm()).isEqualTo(salvo.getCriadoEm().plusSeconds(3600));
        verifyNoInteractions(auditoria);
    }

    @Test
    void reconheceTokensAntigosSemPrefixoComoLegados() {
        assertThat(TokenEmail.ehLegadoConfirmacao("token-anterior")).isTrue();
        assertThat(TokenEmail.ehLegadoConfirmacao("ce2_token-novo")).isFalse();
        assertThat(TokenEmail.ehLegadoConfirmacao("")).isFalse();
    }

    @Test
    void deveConfirmarTokenValidoEAtivarUsuario() throws Exception {
        Usuario usuario = usuarioNaoVerificado();
        String tokenBruto = "ce2_token-valido";
        EmailVerificationToken token = new EmailVerificationToken(
                usuario,
                sha256(tokenBruto),
                Instant.now(),
                Instant.now().plusSeconds(3600)
        );
        when(repository.findUsuarioIdByTokenHash(sha256(tokenBruto))).thenReturn(Optional.of(usuario.getId()));
        when(usuarioRepository.findByIdForUpdate(usuario.getId())).thenReturn(usuario);
        when(repository.findByTokenHash(sha256(tokenBruto))).thenReturn(Optional.of(token));

        Usuario confirmado = service().confirmar(tokenBruto);

        assertThat(confirmado).isSameAs(usuario);
        assertThat(usuario.isEnabled()).isTrue();
        assertThat(token.getUsadoEm()).isNotNull();
        verify(auditoria).registrar(usuario, "conta.confirmacao.concluida", "conta", usuario.getId().toString(),
                Map.of("ativo", true, "verificado", false, "reconfirmacaoPendente", false),
                Map.of("ativo", true, "verificado", true, "reconfirmacaoPendente", false), "SUCESSO");
    }

    @Test
    void deveRejeitarTokenExpirado() throws Exception {
        Usuario usuario = usuarioNaoVerificado();
        String tokenBruto = "token-expirado";
        EmailVerificationToken token = new EmailVerificationToken(
                usuario,
                sha256(tokenBruto),
                Instant.now().minusSeconds(7200),
                Instant.now().minusSeconds(3600)
        );
        when(repository.findUsuarioIdByTokenHash(sha256(tokenBruto))).thenReturn(Optional.of(usuario.getId()));
        when(usuarioRepository.findByIdForUpdate(usuario.getId())).thenReturn(usuario);
        when(repository.findByTokenHash(sha256(tokenBruto))).thenReturn(Optional.of(token));

        assertThatThrownBy(() -> service().confirmarLegado(tokenBruto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("invalido ou expirado");
        assertThat(usuario.isEnabled()).isFalse();
        verifyNoInteractions(auditoria);
    }

    @Test
    void rejeitaTokenNovoNoEndpointLegadoSemConsultarBanco() {
        assertThatThrownBy(() -> service().confirmarLegado("ce2_token-novo"))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .extracting("statusCode")
                .isEqualTo(org.springframework.http.HttpStatus.METHOD_NOT_ALLOWED);

        verifyNoInteractions(repository, usuarioRepository, auditoria);
    }

    @Test
    void rejeitaTokenAusenteNoEndpointLegadoComoMetodoNaoSuportado() {
        assertThatThrownBy(() -> service().confirmarLegado(null))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .extracting("statusCode")
                .isEqualTo(org.springframework.http.HttpStatus.METHOD_NOT_ALLOWED);

        verifyNoInteractions(repository, usuarioRepository, auditoria);
    }

    @Test
    void deveConfirmarTokenLegadoAindaValido() throws Exception {
        Usuario usuario = usuarioNaoVerificado();
        String tokenBruto = "token-anterior";
        String hash = sha256(tokenBruto);
        EmailVerificationToken token = new EmailVerificationToken(
                usuario, hash, Instant.now().minusSeconds(60), Instant.now().plusSeconds(60));
        when(repository.findUsuarioIdByTokenHash(hash)).thenReturn(Optional.of(usuario.getId()));
        when(usuarioRepository.findByIdForUpdate(usuario.getId())).thenReturn(usuario);
        when(repository.findByTokenHash(hash)).thenReturn(Optional.of(token));

        assertThat(service().confirmarLegado(tokenBruto)).isSameAs(usuario);
        assertThat(token.getUsadoEm()).isNotNull();
    }

    @Test
    void deveInvalidarTokenAnteriorAoEmitirNovo() {
        Usuario usuario = usuarioNaoVerificado();
        EmailVerificationToken anterior = new EmailVerificationToken(
                usuario,
                "hash-anterior",
                Instant.now().minusSeconds(30),
                Instant.now().plusSeconds(3600)
        );
        when(usuarioRepository.findByIdAndEmailForUpdate(usuario.getId(), usuario.getEmail()))
                .thenReturn(usuario);
        when(repository.findByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(usuario))
                .thenReturn(List.of(anterior));

        service().emitir(usuario);

        assertThat(anterior.getInvalidadoEm()).isNotNull();
    }

    @Test
    void auditaReenvioAposEmitirNovoToken() {
        Usuario usuario = usuarioNaoVerificado();
        when(usuarioRepository.findByIdAndEmailForUpdate(usuario.getId(), usuario.getEmail())).thenReturn(usuario);

        String tokenBruto = service().reenviar(usuario, null);

        ArgumentCaptor<EmailVerificationToken> captor = ArgumentCaptor.forClass(EmailVerificationToken.class);
        var ordem = org.mockito.Mockito.inOrder(repository, auditoria);
        ordem.verify(repository).save(captor.capture());
        assertThat(captor.getValue().getTokenHash()).isEqualTo(TokenEmail.hash(tokenBruto));
        ordem.verify(auditoria).registrar(null, "conta.confirmacao.reenvio.solicitado", "conta",
                usuario.getId().toString(), null, Map.of("confirmacaoPendente", true), "SOLICITADO");
    }

    @Test
    void naoAuditaReenvioBloqueadoPeloLimite() {
        Usuario usuario = usuarioNaoVerificado();
        when(usuarioRepository.findByIdAndEmailForUpdate(usuario.getId(), usuario.getEmail())).thenReturn(usuario);
        when(repository.findTopByUsuarioOrderByCriadoEmDesc(usuario)).thenReturn(Optional.of(
                new EmailVerificationToken(usuario, "hash-anterior", Instant.now(), Instant.now().plusSeconds(3600))));

        assertThatThrownBy(() -> service().reenviar(usuario, null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Aguarde");

        verifyNoInteractions(auditoria);
    }

    private EmailVerificationTokenService service() {
        return new EmailVerificationTokenService(repository, usuarioRepository, auditoria);
    }

    private Usuario usuarioNaoVerificado() {
        return new Usuario(
                UUID.randomUUID(),
                "Maria",
                "maria@discente.ifpe.edu.br",
                "hash",
                null,
                UsuarioRole.ALUNO,
                false
        );
    }

    private static String sha256(String valor) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(valor.getBytes(StandardCharsets.UTF_8));
        StringBuilder hexadecimal = new StringBuilder();
        for (byte value : digest) {
            hexadecimal.append(String.format("%02x", value));
        }
        return hexadecimal.toString();
    }
}
