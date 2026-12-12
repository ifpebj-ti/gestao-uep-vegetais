package com.gestao.uep.integration;

import com.gestao.uep.domain.auditoria.EventoAuditoriaRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.DadosProfessorDTO;
import com.gestao.uep.infra.auditoria.RequestId;
import com.gestao.uep.services.EmailService;
import com.gestao.uep.services.ProfessorAdminService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verifyNoInteractions;

@SpringBootTest
@ActiveProfiles("integration")
class AuditoriaPersistenceIT {

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ProfessorAdminService professores;
    @Autowired private UsuarioRepository usuarios;
    @Autowired private EventoAuditoriaRepository eventos;
    @Autowired private EntityManager em;
    @Autowired private PlatformTransactionManager transactionManager;
    @MockitoBean private EmailService email;

    private final String requestId = UUID.randomUUID().toString();
    private final DadosProfessorDTO dados = new DadosProfessorDTO(
            "Professor IT", requestId + "@ifpe.edu.br", "fruticultura");
    private Usuario administrador;

    @AfterEach
    void limpar() {
        MDC.remove(RequestId.MDC_KEY);
        jdbc.update("DELETE FROM eventos_auditoria WHERE request_id = ?", requestId);
        jdbc.update("DELETE FROM convites_professor WHERE usuario_id IN (SELECT id FROM usuarios WHERE email = ?)",
                dados.email());
        jdbc.update("DELETE FROM usuarios WHERE email = ?", dados.email());
        if (administrador != null) usuarios.deleteById(administrador.getId());
    }

    @Test
    void aplicaV24EIndices() {
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '24' AND success = TRUE", Integer.class
        )).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname IN " +
                        "('idx_eventos_auditoria_ocorrido_em', 'idx_eventos_auditoria_request_id', " +
                        "'idx_eventos_auditoria_ator', 'idx_eventos_auditoria_acao', 'idx_eventos_auditoria_recurso')",
                Integer.class
        )).isEqualTo(5);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void persisteContaSolicitacaoEResultadoSmtpCorrelacionados(boolean smtpDisponivel) {
        autenticarAdministrador();
        var leituraIndependente = new TransactionTemplate(transactionManager);
        leituraIndependente.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        doAnswer(chamada -> {
            leituraIndependente.executeWithoutResult(status ->
                    assertThat(usuarios.findByEmail(dados.email())).isNotNull());
            MDC.remove(RequestId.MDC_KEY);
            if (!smtpDisponivel) throw new MailSendException("detalhe privado");
            return null;
        }).when(email).enviarConviteProfessor(anyString(), anyString());

        var criacao = professores.criar(administrador, dados);

        assertThat(criacao.envio().foiEnviado()).isEqualTo(smtpDisponivel);
        var professor = usuarios.findByEmail(dados.email());
        assertThat(professor.getId()).isEqualTo(criacao.professor().id());
        String filtro = " FROM eventos_auditoria WHERE request_id = ? AND ator_id = ? AND ator_papel = 'ADMIN' "
                + "AND tipo_recurso = 'professor' AND recurso_id = ? ";
        Object[] parametros = {requestId, administrador.getId(), professor.getId().toString()};
        await().atMost(Duration.ofSeconds(5)).untilAsserted(() -> assertThat(
                jdbc.queryForObject("SELECT count(*)" + filtro, Integer.class, parametros)).isEqualTo(3));
        assertThat(jdbc.queryForObject("SELECT resultado" + filtro
                + "AND acao = 'professor.conta.criada' AND antes IS NULL AND depois ->> 'uep' = 'fruticultura'",
                String.class, parametros)).isEqualTo("SUCESSO");
        assertThat(jdbc.queryForObject("SELECT resultado" + filtro + "AND acao = 'professor.convite.emitido'",
                String.class, parametros)).isEqualTo("SOLICITADO");
        await().atMost(Duration.ofSeconds(5)).untilAsserted(() -> assertThat(jdbc.queryForObject(
                "SELECT resultado" + filtro
                        + "AND acao = 'professor.convite.envio' AND antes IS NULL AND depois IS NULL",
                String.class, parametros)).isEqualTo(smtpDisponivel ? "SUCESSO" : "FALHA"));
    }

    @Test
    void reverteContaConviteEEventosSemEnviarQuandoTransacaoFalha() {
        autenticarAdministrador();
        assertThatThrownBy(() -> new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            professores.criar(administrador, dados);
            em.flush();
            assertThat(jdbc.queryForObject("SELECT count(*) FROM eventos_auditoria WHERE request_id = ?",
                    Integer.class, requestId)).isEqualTo(2);
            throw new IllegalStateException("forçar rollback de integração");
        })).isInstanceOf(IllegalStateException.class).hasMessage("forçar rollback de integração");

        assertThat(usuarios.findByEmail(dados.email())).isNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM eventos_auditoria WHERE request_id = ?",
                Integer.class, requestId)).isZero();
        verifyNoInteractions(email);
    }

    @Test
    @Transactional
    void expurgoPreservaInstanteLimiteEPosteriores() {
        Instant limite = Instant.parse("2000-01-01T00:00:00Z");
        for (int micros : new int[]{-1, 0, 1}) {
            jdbc.update("""
                    INSERT INTO eventos_auditoria (id, ocorrido_em, request_id, ator_papel, acao,
                          tipo_recurso, recurso_id, resultado) VALUES (?, ?, ?, 'SYSTEM', 'teste', 'teste', ?, 'SUCESSO')
                    """, UUID.randomUUID(), Timestamp.from(limite.plusNanos(micros * 1000L)), requestId,
                    Integer.toString(micros));
        }

        eventos.excluirAnterioresA(limite);

        assertThat(jdbc.queryForList("SELECT recurso_id FROM eventos_auditoria WHERE request_id = ? "
                + "ORDER BY ocorrido_em", String.class, requestId)).containsExactly("0", "1");
    }

    private void autenticarAdministrador() {
        administrador = usuarios.saveAndFlush(new Usuario("Admin IT", requestId + "@example.test",
                "hash-teste", UsuarioRole.ADMIN));
        MDC.put(RequestId.MDC_KEY, requestId);
    }
}
