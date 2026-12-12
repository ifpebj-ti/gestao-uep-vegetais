package com.gestao.uep.services;

import com.gestao.uep.domain.auditoria.EventoAuditoriaRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.temporal.ChronoUnit;

@Service
public class AuditoriaExpurgoService {

    private final EventoAuditoriaRepository repository;
    private final Clock clock;
    private final int diasDeRetencao;

    public AuditoriaExpurgoService(
            EventoAuditoriaRepository repository,
            Clock clock,
            @Value("${app.audit.retention-days:0}") int diasDeRetencao
    ) {
        this.repository = repository;
        this.clock = clock;
        this.diasDeRetencao = diasDeRetencao;
    }

    @Scheduled(cron = "#{${app.audit.retention-days:0} > 0 ? '0 0 3 * * *' : '-'}", zone = "UTC")
    @Transactional
    public void expurgar() {
        if (diasDeRetencao > 0) {
            repository.excluirAnterioresA(clock.instant().minus(diasDeRetencao, ChronoUnit.DAYS));
        }
    }
}
