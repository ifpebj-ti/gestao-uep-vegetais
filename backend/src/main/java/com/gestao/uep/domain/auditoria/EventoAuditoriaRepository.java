package com.gestao.uep.domain.auditoria;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.UUID;

public interface EventoAuditoriaRepository extends Repository<EventoAuditoria, UUID> {

    EventoAuditoria save(EventoAuditoria evento);

    @Modifying
    @Query("delete from EventoAuditoria evento where evento.ocorridoEm < :limite")
    int excluirAnterioresA(@Param("limite") Instant limite);
}
