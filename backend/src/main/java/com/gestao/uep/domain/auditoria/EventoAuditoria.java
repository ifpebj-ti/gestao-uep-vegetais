package com.gestao.uep.domain.auditoria;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "eventos_auditoria")
@Immutable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class EventoAuditoria {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "ocorrido_em", nullable = false)
    private Instant ocorridoEm;

    @Column(name = "request_id", length = 36, nullable = false)
    private String requestId;

    @Column(name = "ator_id")
    private UUID atorId;

    @Column(name = "ator_papel", nullable = false)
    private String atorPapel;

    @Column(nullable = false)
    private String acao;

    @Column(name = "tipo_recurso", nullable = false)
    private String tipoRecurso;

    @Column(name = "recurso_id", nullable = false)
    private String recursoId;

    @Column(nullable = false)
    private String resultado;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> antes;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> depois;

    public EventoAuditoria(
            Instant ocorridoEm, String requestId, UUID atorId, String atorPapel, String acao,
            String tipoRecurso, String recursoId, String resultado, Map<String, Object> antes,
            Map<String, Object> depois
    ) {
        this.ocorridoEm = ocorridoEm;
        this.requestId = requestId;
        this.atorId = atorId;
        this.atorPapel = atorPapel;
        this.acao = acao;
        this.tipoRecurso = tipoRecurso;
        this.recursoId = recursoId;
        this.resultado = resultado;
        this.antes = antes;
        this.depois = depois;
    }
}
