package com.gestao.uep.services;

import com.gestao.uep.domain.auditoria.EventoAuditoriaRepository;
import com.gestao.uep.infra.auditoria.AuditoriaConfiguration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.config.ScheduledTaskHolder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class AuditoriaExpurgoServiceTest {

    private final EventoAuditoriaRepository repository = mock(EventoAuditoriaRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-08T14:00:00Z"), ZoneOffset.UTC);
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withUserConfiguration(AuditoriaConfiguration.class, AuditoriaExpurgoService.class)
            .withBean(EventoAuditoriaRepository.class, () -> repository);

    @Test
    void semConfiguracaoNaoAgendaExpurgo() {
        context.run(app -> {
            assertThat(app.getBean(ScheduledTaskHolder.class).getScheduledTasks()).isEmpty();
            app.getBean(AuditoriaExpurgoService.class).expurgar();
            verifyNoInteractions(repository);
        });
    }

    @ParameterizedTest
    @ValueSource(ints = {0, -10})
    void naoAgendaNemExcluiComValorNaoPositivo(int dias) {
        context.withPropertyValues("app.audit.retention-days=" + dias).run(app -> {
            assertThat(app.getBean(ScheduledTaskHolder.class).getScheduledTasks()).isEmpty();
            app.getBean(AuditoriaExpurgoService.class).expurgar();
            verifyNoInteractions(repository);
        });
    }

    @Test
    void comValorPositivoAgendaExpurgo() {
        context.withPropertyValues("app.audit.retention-days=30").run(app ->
                assertThat(app.getBean(ScheduledTaskHolder.class).getScheduledTasks()).hasSize(1));
    }

    @Test
    void excluiSomenteEventosAnterioresAoLimiteCalculadoNoRelogio() {
        new AuditoriaExpurgoService(repository, clock, 30).expurgar();

        verify(repository).excluirAnterioresA(Instant.parse("2026-11-08T14:00:00Z"));
    }
}
