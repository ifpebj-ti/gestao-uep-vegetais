package com.gestao.uep.infra.security;

import com.gestao.uep.domain.auditoria.EventoAuditoria;
import com.gestao.uep.domain.auditoria.EventoAuditoriaRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.AuditoriaService;
import com.gestao.uep.services.EmailInstitucionalService;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Clock;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminBootstrapTest {

    @Test
    void auditaApenasAPrimeiraCriacaoComoSistema() {
        var ambiente = new MockEnvironment().withProperty("ADMIN_BOOTSTRAP_EMAIL", "admin@example.org")
                .withProperty("ADMIN_BOOTSTRAP_PASSWORD", "credencial-de-teste");
        var usuarios = mock(UsuarioRepository.class);
        var eventos = mock(EventoAuditoriaRepository.class);
        var bootstrap = new AdminBootstrap(ambiente, mock(JdbcTemplate.class), usuarios,
                new EmailInstitucionalService(), mock(PasswordEncoder.class), mock(Validator.class),
                new AuditoriaService(eventos, Clock.systemUTC()));
        UUID id = UUID.randomUUID();
        when(usuarios.existsByRole(UsuarioRole.ADMIN)).thenReturn(false, true);
        when(usuarios.save(any())).thenAnswer(chamada -> {
            Usuario admin = chamada.getArgument(0);
            ReflectionTestUtils.setField(admin, "id", id);
            return admin;
        });
        when(eventos.save(any())).thenAnswer(chamada -> chamada.getArgument(0));

        TransactionSynchronizationManager.initSynchronization();
        try {
            bootstrap.run(null);
            bootstrap.run(null);
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }

        verify(usuarios).save(any());
        var captor = ArgumentCaptor.forClass(EventoAuditoria.class);
        verify(eventos).save(captor.capture());
        EventoAuditoria evento = captor.getValue();
        assertThat(evento.getAcao()).isEqualTo("admin.conta.criada");
        assertThat(evento.getAtorPapel()).isEqualTo("SYSTEM");
        assertThat(evento.getAtorId()).isNull();
        assertThat(evento.getRecursoId()).isEqualTo(id.toString());
        assertThat(evento.getAntes()).isNull();
        assertThat(evento.getDepois()).isEqualTo(Map.of("papel", "ADMIN", "ativo", true));
    }
}
