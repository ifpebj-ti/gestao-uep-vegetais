package com.gestao.uep.services;

import com.gestao.uep.domain.auditoria.EventoAuditoria;
import com.gestao.uep.domain.usuario.ConviteProfessor;
import com.gestao.uep.domain.usuario.ConviteProfessorRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.core.task.TaskExecutor;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ConviteProfessorServiceTest {

    @Mock
    private ConviteProfessorRepository convites;

    @Mock
    private UsuarioRepository usuarios;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private EmailVerificationTokenService verificationTokenService;

    @Mock
    private EmailService emailService;

    @Mock
    private AuditoriaService auditoria;

    @Mock
    private EventoAuditoria solicitacao;

    @Mock
    private TaskExecutor auditResultExecutor;

    private final Usuario administrador = new Usuario(
            UUID.randomUUID(), "Admin", "admin@example.org", "hash", null, UsuarioRole.ADMIN, true);

    @AfterEach
    void limparSincronizacaoTransacional() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void identificaConvitePendenteSomenteParaProfessorInativo() {
        Usuario professor = professorInativo();
        when(convites.existsByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(professor)).thenReturn(true);
        ConviteProfessorService service = service();

        assertThat(service.convitePendente(professor)).isTrue();
        professor.ativar();
        assertThat(service.convitePendente(professor)).isFalse();
        verify(convites).existsByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(professor);
    }

    @Test
    void salvaConviteEEnviaEmailDepoisDoCommit() {
        Usuario professor = professorInativo();
        when(convites.findByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(professor)).thenReturn(List.of());
        TransactionSynchronizationManager.initSynchronization();

        when(auditoria.registrar(administrador, "professor.convite.emitido", "professor", professor.getId().toString(),
                Map.of("convitePendente", false), Map.of("convitePendente", true), "SOLICITADO")).thenReturn(solicitacao);
        ConviteProfessorService.EnvioEmail envio = service().enviarConvite(professor, administrador, false);

        ArgumentCaptor<ConviteProfessor> conviteCaptor = ArgumentCaptor.forClass(ConviteProfessor.class);
        verify(convites).save(conviteCaptor.capture());
        assertThat(conviteCaptor.getValue().estaAtivo(Instant.now())).isTrue();
        Instant criadoEm = (Instant) org.springframework.test.util.ReflectionTestUtils.getField(
                conviteCaptor.getValue(), "criadoEm");
        Instant expiraEm = (Instant) org.springframework.test.util.ReflectionTestUtils.getField(
                conviteCaptor.getValue(), "expiraEm");
        assertThat(expiraEm).isEqualTo(criadoEm.plusSeconds(24 * 60 * 60));
        assertThat(envio.foiEnviado()).isFalse();
        verify(auditoria, never()).registrarResultadoEnvio(any(), any(), org.mockito.ArgumentMatchers.anyBoolean());

        for (TransactionSynchronization synchronization : TransactionSynchronizationManager.getSynchronizations()) {
            synchronization.afterCommit();
        }
        assertThat(envio.foiEnviado()).isTrue();
        verify(emailService).enviarConviteProfessor(eq(professor.getEmail()), any());
        org.mockito.ArgumentCaptor<Runnable> tarefa = org.mockito.ArgumentCaptor.forClass(Runnable.class);
        verify(auditResultExecutor).execute(tarefa.capture());
        verify(auditoria, never()).registrarResultadoEnvio(any(), any(), org.mockito.ArgumentMatchers.anyBoolean());
        tarefa.getValue().run();
        verify(auditoria).registrarResultadoEnvio(solicitacao, "professor.convite.envio", true);
    }

    @Test
    void mantemConviteSalvoQuandoEmailFalhaNoCommit() {
        Usuario professor = professorInativo();
        ConviteProfessor anterior = new ConviteProfessor(professor, "hash", Instant.now(), Instant.now().plusSeconds(60));
        when(convites.findByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(professor)).thenReturn(List.of(anterior));
        doThrow(new MailSendException("SMTP indisponível"))
                .when(emailService).enviarConviteProfessor(eq(professor.getEmail()), any());
        TransactionSynchronizationManager.initSynchronization();

        when(auditoria.registrar(administrador, "professor.convite.reenvio.solicitado", "professor", professor.getId().toString(),
                Map.of("convitePendente", true), Map.of("convitePendente", true), "SOLICITADO")).thenReturn(solicitacao);
        ConviteProfessorService.EnvioEmail envio = service().enviarConvite(professor, administrador, true);
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);

        assertThat(envio.foiEnviado()).isFalse();
        verify(convites).save(any(ConviteProfessor.class));
        org.mockito.ArgumentCaptor<Runnable> tarefa = org.mockito.ArgumentCaptor.forClass(Runnable.class);
        verify(auditResultExecutor).execute(tarefa.capture());
        tarefa.getValue().run();
        verify(auditoria).registrarResultadoEnvio(solicitacao, "professor.convite.envio", false);
    }

    @Test
    void emiteConfirmacaoParaNovoEmailDepoisDoCommit() {
        Usuario professor = new Usuario(
                UUID.randomUUID(), "Ana", "ana@belojardim.ifpe.edu.br", "senha",
                null, UsuarioRole.PROFESSOR, true
        );
        professor.alterarEmail("ana.nova@belojardim.ifpe.edu.br");
        when(verificationTokenService.emitir(professor)).thenReturn("token-confirmacao");
        TransactionSynchronizationManager.initSynchronization();

        when(auditoria.registrar(administrador, "professor.confirmacao.solicitada", "professor",
                professor.getId().toString(), null, null, "SOLICITADO")).thenReturn(solicitacao);
        ConviteProfessorService.EnvioEmail envio = service().enviarConfirmacaoDeNovoEmail(professor, administrador);

        assertThat(professor.isConfirmacaoNovoEmailPendente()).isTrue();
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        assertThat(envio.foiEnviado()).isTrue();
        verify(emailService).enviarConfirmacao("ana.nova@belojardim.ifpe.edu.br", "token-confirmacao");
        org.mockito.ArgumentCaptor<Runnable> tarefa = org.mockito.ArgumentCaptor.forClass(Runnable.class);
        verify(auditResultExecutor).execute(tarefa.capture());
        tarefa.getValue().run();
        verify(auditoria).registrarResultadoEnvio(solicitacao, "professor.confirmacao.envio", true);
    }

    @Test
    void registraResultadoDeEnvioEmTarefaSeparadaDoCommit() {
        Usuario professor = professorInativo();
        when(convites.findByUsuarioAndUsadoEmIsNullAndInvalidadoEmIsNull(professor)).thenReturn(List.of());
        when(auditoria.registrar(administrador, "professor.convite.emitido", "professor", professor.getId().toString(),
                Map.of("convitePendente", false), Map.of("convitePendente", true), "SOLICITADO")).thenReturn(solicitacao);
        org.mockito.ArgumentCaptor<Runnable> tarefa = org.mockito.ArgumentCaptor.forClass(Runnable.class);
        TransactionSynchronizationManager.initSynchronization();

        ConviteProfessorService.EnvioEmail envio = service().enviarConvite(professor, administrador, false);
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);

        assertThat(envio.foiEnviado()).isTrue();
        verify(auditResultExecutor).execute(tarefa.capture());
        verify(auditoria, never()).registrarResultadoEnvio(any(), any(), org.mockito.ArgumentMatchers.anyBoolean());

        tarefa.getValue().run();

        verify(auditoria).registrarResultadoEnvio(solicitacao, "professor.convite.envio", true);
    }

    @Test
    void aceitaConviteValidoAtivaContaEAtualizaSenha() {
        Usuario professor = professorInativo();
        String tokenBruto = "convite-valido";
        String tokenHash = TokenEmail.hash(tokenBruto);
        ConviteProfessor convite = new ConviteProfessor(
                professor, tokenHash, Instant.now(), Instant.now().plusSeconds(3600)
        );
        when(convites.findUsuarioIdByTokenHash(tokenHash)).thenReturn(Optional.of(professor.getId()));
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.findByTokenHash(tokenHash)).thenReturn(Optional.of(convite));
        when(passwordEncoder.encode("senha-segura")).thenReturn("senha-criptografada");

        service().aceitar(tokenBruto, "senha-segura");

        assertThat(professor.isAtivo()).isTrue();
        assertThat(professor.isEmailVerificado()).isTrue();
        assertThat(professor.getPassword()).isEqualTo("senha-criptografada");
        assertThat(convite.estaAtivo(Instant.now())).isFalse();
        verify(auditoria).registrar(professor, "professor.convite.aceito", "professor", professor.getId().toString(),
                Map.of("ativo", false, "verificado", false, "convitePendente", true),
                Map.of("ativo", true, "verificado", true, "convitePendente", false), "SUCESSO");
    }

    @Test
    void rejeitaSenhaComMaisDe72BytesAntesDeConsultarBanco() {
        assertThatThrownBy(() -> service().aceitar("token", "á".repeat(37)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("72 bytes");

        verifyNoInteractions(convites, usuarios, passwordEncoder, verificationTokenService, emailService, auditoria);
    }

    @Test
    void rejeitaConviteExpirado() {
        Usuario professor = professorInativo();
        String tokenBruto = "convite-expirado";
        String tokenHash = TokenEmail.hash(tokenBruto);
        ConviteProfessor convite = new ConviteProfessor(
                professor, tokenHash, Instant.now().minusSeconds(7200), Instant.now().minusSeconds(3600)
        );
        when(convites.findUsuarioIdByTokenHash(tokenHash)).thenReturn(Optional.of(professor.getId()));
        when(usuarios.findByIdForUpdate(professor.getId())).thenReturn(professor);
        when(convites.findByTokenHash(tokenHash)).thenReturn(Optional.of(convite));

        assertThatThrownBy(() -> service().aceitar(tokenBruto, "senha-segura"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Convite inválido ou expirado");

        assertThat(professor.isAtivo()).isFalse();
        verify(passwordEncoder, never()).encode(any());
        verifyNoInteractions(auditoria);
    }

    private ConviteProfessorService service() {
        return new ConviteProfessorService(
                convites, usuarios, passwordEncoder, verificationTokenService, emailService,
                auditoria, auditResultExecutor);
    }

    private static Usuario professorInativo() {
        Usuario professor = new Usuario(
                UUID.randomUUID(), "Ana", "ana@belojardim.ifpe.edu.br", "senha-antiga",
                null, UsuarioRole.PROFESSOR, false
        );
        professor.desativar();
        return professor;
    }
}
