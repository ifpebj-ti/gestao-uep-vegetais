package com.gestao.uep.integration;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.infra.auditoria.RequestId;
import com.gestao.uep.services.AuditoriaService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("integration")
class AuditoriaPersistenceIT {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private CanteiroRepository canteiros;

    @Autowired
    private AuditoriaService auditoria;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private String canteiroId;
    private String codigo;
    private String requestId;

    @AfterEach
    void limpar() {
        MDC.remove(RequestId.MDC_KEY);
        if (requestId != null) jdbc.update("DELETE FROM eventos_auditoria WHERE request_id = ?", requestId);
        if (canteiroId != null) jdbc.update("DELETE FROM canteiros WHERE id = ?", canteiroId);
    }

    @Test
    void aplicaV24IndicesEPersisteEventoCorrelacionadoComMutacao() {
        prepararIds();

        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '24' AND success = TRUE", Integer.class
        )).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname IN " +
                        "('idx_eventos_auditoria_ocorrido_em', 'idx_eventos_auditoria_request_id', " +
                        "'idx_eventos_auditoria_ator', 'idx_eventos_auditoria_acao', 'idx_eventos_auditoria_recurso')",
                Integer.class
        )).isEqualTo(5);

        MDC.put(RequestId.MDC_KEY, requestId);
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            canteiros.saveAndFlush(new Canteiro(canteiroId, codigo, "Auditoria IT"));
            auditoria.registrar(null, "canteiro.criado", "canteiro", canteiroId,
                    null, Map.of("uep", "olericultura", "codigo", codigo), "SUCESSO");
        });

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM canteiros WHERE id = ?", Integer.class, canteiroId))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM eventos_auditoria WHERE request_id = ? AND ator_papel = 'ANONYMOUS' " +
                        "AND ator_id IS NULL AND acao = 'canteiro.criado' AND recurso_id = ? " +
                        "AND depois ->> 'codigo' = ?",
                Integer.class, requestId, canteiroId, codigo
        )).isEqualTo(1);
    }

    @Test
    void reverteEventoERecursoJuntosQuandoTransacaoFalha() {
        prepararIds();
        MDC.put(RequestId.MDC_KEY, requestId);
        TransactionTemplate transactions = new TransactionTemplate(transactionManager);

        assertThatThrownBy(() -> transactions.executeWithoutResult(status -> {
            canteiros.saveAndFlush(new Canteiro(canteiroId, codigo, "Auditoria rollback IT"));
            auditoria.registrar(null, "canteiro.criado", "canteiro", canteiroId,
                    null, Map.of("uep", "olericultura"), "SUCESSO");
            throw new IllegalStateException("forçar rollback de integração");
        })).isInstanceOf(IllegalStateException.class)
                .hasMessage("forçar rollback de integração");

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM canteiros WHERE id = ?", Integer.class, canteiroId))
                .isZero();
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM eventos_auditoria WHERE request_id = ?", Integer.class, requestId
        )).isZero();
    }

    private void prepararIds() {
        String sufixo = UUID.randomUUID().toString();
        canteiroId = "audit-it-" + sufixo;
        codigo = "AIT" + sufixo.substring(0, 8);
        requestId = UUID.randomUUID().toString();
    }
}
