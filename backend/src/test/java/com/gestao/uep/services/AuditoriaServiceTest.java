package com.gestao.uep.services;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.gestao.uep.domain.auditoria.EventoAuditoria;
import com.gestao.uep.domain.auditoria.EventoAuditoriaRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.infra.auditoria.RequestId;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuditoriaServiceTest {

    private static final Instant AGORA = Instant.parse("2026-12-08T14:00:00Z");
    private static final String REQUEST_ID = "2414968A-4597-4C23-B3DF-0947E688B0AD";

    @Mock
    private EventoAuditoriaRepository repository;

    @AfterEach
    void limpaMdc() {
        MDC.remove(RequestId.MDC_KEY);
    }

    @Test
    void gravaMetadadosDoAtorESomenteOsSnapshotsFornecidos() throws SQLException {
        when(repository.save(any())).thenAnswer(invocacao -> invocacao.getArgument(0));
        UUID atorId = UUID.randomUUID();
        Usuario ator = new Usuario(atorId, "Nome privado", "contato@example.com", "credencial",
                null, UsuarioRole.ADMIN, true);
        Map<String, Object> detalhe = new LinkedHashMap<>();
        detalhe.put("confirmado", null);
        detalhe.put("ativo", true);
        List<Object> estado = new ArrayList<>(List.of(detalhe, new int[]{1, 2}));
        MDC.put(RequestId.MDC_KEY, REQUEST_ID);

        emTransacao(status -> service().registrar(ator, "professor.uep.alterada", "professor", atorId.toString(),
                Map.of("uep", "UEP-01"), Map.of("uep", "UEP-02", "estado", estado, "ator", atorId), "SUCESSO"));
        detalhe.put("senha", "indevido");
        estado.clear();

        EventoAuditoria evento = eventoGravado();
        assertThat(evento.getAtorId()).isEqualTo(atorId);
        assertThat(evento.getAtorPapel()).isEqualTo("ADMIN");
        assertThat(evento.getOcorridoEm()).isEqualTo(AGORA);
        assertThat(evento.getRequestId()).isEqualTo(REQUEST_ID);
        assertThat(evento.getAcao()).isEqualTo("professor.uep.alterada");
        assertThat(evento.getTipoRecurso()).isEqualTo("professor");
        assertThat(evento.getRecursoId()).isEqualTo(atorId.toString());
        assertThat(evento.getResultado()).isEqualTo("SUCESSO");
        assertThat(evento.getAntes()).isEqualTo(Map.of("uep", "UEP-01"));
        Map<String, Object> detalheEsperado = new LinkedHashMap<>();
        detalheEsperado.put("confirmado", null);
        detalheEsperado.put("ativo", true);
        assertThat(evento.getDepois()).isEqualTo(Map.of(
                "uep", "UEP-02", "estado", List.of(detalheEsperado, List.of(1, 2)), "ator", atorId.toString()));
    }

    @Test
    void aceitaChavesLegitimasComIpComoParteDeOutraPalavra() throws SQLException {
        when(repository.save(any())).thenAnswer(invocacao -> invocacao.getArgument(0));
        Map<String, Object> snapshot = Map.of(
                "membership", true, "MEMBERSHIP", true, "membershipV4", true, "relationshipAddress", "interno");

        emTransacao(status -> service().registrar(null, "acao", "tipo", "id", snapshot, null, "SUCESSO"));

        assertThat(eventoGravado().getAntes()).isEqualTo(snapshot);
    }

    @Test
    void representaAtorAnonimoEGeraUuidQuandoNaoHaRequestId() throws SQLException {
        when(repository.save(any())).thenAnswer(invocacao -> invocacao.getArgument(0));

        emTransacao(status -> service().registrar(null, "conta.registrada", "conta", "uuid", null, null, "SUCESSO"));

        EventoAuditoria evento = eventoGravado();
        assertThat(evento.getAtorId()).isNull();
        assertThat(evento.getAtorPapel()).isEqualTo("ANONYMOUS");
        assertThat(UUID.fromString(evento.getRequestId())).isNotNull();
        assertThat(evento.getAntes()).isNull();
        assertThat(evento.getDepois()).isNull();
        assertThat(MDC.get(RequestId.MDC_KEY)).isNull();
    }

    @Test
    void geraUuidQuandoIdNoMdcEInvalido() throws SQLException {
        when(repository.save(any())).thenAnswer(invocacao -> invocacao.getArgument(0));
        MDC.put(RequestId.MDC_KEY, "1-2-3-4-5");

        emTransacao(status -> service().registrar(null, "conta.registrada", "conta", "uuid", null, null, "SUCESSO"));

        assertThat(UUID.fromString(eventoGravado().getRequestId()).toString()).isNotEqualTo("1-2-3-4-5");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "SeNhA", "PASSWORD", "senhaHash", "access_token", "JWT", "ClientSecret", "segredo",
            "AUTHORIZATION", "body", "E-Mail", "name", "nomeCompleto", "IP", "CLIENTIPADDRESS",
            "requestIp", "requestip", "REQUESTIP", "clientIpV4", "clientipv4", "CLIENTIPV4",
            "origem_ipv6_capturada", "origem_IPv6_capturada", "ORIGEM_IPV6_CAPTURADA", "origem_iPv6_capturada",
            "origemIPv6Capturada",
            "publicIp", "publicip", "PUBLICIP", "userIpAddress", "useripaddress", "USERIPADDRESS", "redeIpSecundaria"
    })
    void rejeitaChavesSensiveisAninhadasAntesDeGravar(String chaveSensivel) {
        Map<String, Object> depois = Map.of("estado", List.of(Map.of(chaveSensivel, "privado")));

        assertThatThrownBy(() -> service().registrar(null, "acao", "tipo", "id", Map.of(), depois, "SUCESSO"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Chave inválida no snapshot de auditoria");
        verifyNoInteractions(repository);
    }

    @Test
    void rejeitaEntidadeENumerosNaoRepresentaveisEmJson() {
        Usuario ator = new Usuario("Nome", "contato@example.com", "credencial", UsuarioRole.ADMIN);
        for (Object valor : List.of(ator, Double.NaN, Float.POSITIVE_INFINITY)) {
            assertThatThrownBy(() -> service().registrar(
                    ator, "acao", "tipo", "id", Map.of("estado", valor), null, "SUCESSO"))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessage("Valor incompatível com JSON no snapshot de auditoria");
        }
        verifyNoInteractions(repository);
    }

    @Test
    void rejeitaReferenciaCiclica() {
        List<Object> lista = new ArrayList<>();
        lista.add(lista);

        assertThatThrownBy(() -> service().registrar(
                null, "acao", "tipo", "id", Map.of("estado", lista), null, "SUCESSO"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Referência cíclica no snapshot de auditoria");
        verifyNoInteractions(repository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void confirmaResultadoDoTransporteEmOutraConexaoComAMesmaCorrelacao(boolean enviado) throws SQLException {
        DataSource fonte = mock(DataSource.class);
        Connection principal = mock(Connection.class);
        Connection entrega = mock(Connection.class);
        when(fonte.getConnection()).thenReturn(principal, entrega);
        when(repository.save(any())).thenAnswer(chamada -> chamada.getArgument(0));
        var gerenciador = new DataSourceTransactionManager(fonte);
        var proxy = new ProxyFactory(service());
        proxy.addAdvice(new TransactionInterceptor(gerenciador, new AnnotationTransactionAttributeSource()));
        var auditoria = (AuditoriaService) proxy.getProxy();
        var admin = new Usuario(UUID.randomUUID(), "Admin", "contato@example.test", "hash",
                null, UsuarioRole.ADMIN, true);
        String recursoId = UUID.randomUUID().toString();
        MDC.put(RequestId.MDC_KEY, REQUEST_ID);
        new TransactionTemplate(gerenciador).executeWithoutResult(status -> {
            EventoAuditoria solicitacao = auditoria.registrar(admin, "professor.convite.emitido", "professor",
                    recursoId, null, Map.of("convitePendente", true), "SOLICITADO");
            MDC.remove(RequestId.MDC_KEY);
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    auditoria.registrarResultadoEnvio(solicitacao, "professor.convite.envio", enviado);
                }
            });
        });

        verify(principal).commit();
        verify(entrega).commit();
        var captor = ArgumentCaptor.forClass(EventoAuditoria.class);
        verify(repository, times(2)).save(captor.capture());
        var resultado = captor.getAllValues().getLast();
        assertThat(resultado.getRequestId()).isEqualTo(REQUEST_ID);
        assertThat(resultado.getAtorId()).isEqualTo(admin.getId());
        assertThat(resultado.getAtorPapel()).isEqualTo("ADMIN");
        assertThat(resultado.getTipoRecurso()).isEqualTo("professor");
        assertThat(resultado.getRecursoId()).isEqualTo(recursoId);
        assertThat(resultado.getResultado()).isEqualTo(enviado ? "SUCESSO" : "FALHA");
        assertThat(resultado.getAntes()).isNull();
        assertThat(resultado.getDepois()).isNull();
    }

    @Test
    void exigeTransacaoAtiva() {
        var gerenciador = new DataSourceTransactionManager(mock(DataSource.class));
        var proxy = new ProxyFactory(service());
        proxy.addAdvice(new TransactionInterceptor(gerenciador, new AnnotationTransactionAttributeSource()));
        var auditoriaTransacional = (AuditoriaService) proxy.getProxy();

        assertThatThrownBy(() -> auditoriaTransacional.registrar(
                null, "acao", "tipo", "id", null, null, "SUCESSO"))
                .isInstanceOf(IllegalTransactionStateException.class);
        verifyNoInteractions(repository);
    }

    @Test
    void registraIdentificadoresEmLogEstruturadoSomenteAposCommit() throws SQLException {
        UUID eventoId = UUID.randomUUID();
        when(repository.save(any())).thenAnswer(invocacao -> {
            EventoAuditoria evento = invocacao.getArgument(0);
            ReflectionTestUtils.setField(evento, "id", eventoId);
            return evento;
        });
        MDC.put(RequestId.MDC_KEY, REQUEST_ID);
        Logger logger = (Logger) LoggerFactory.getLogger(AuditoriaService.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            emTransacao(status -> {
                service().registrar(null, "acao", "tipo", "id",
                        Map.of("uep", "UEP-01"), Map.of("uep", "UEP-02"), "SUCESSO");
                assertThat(appender.list).isEmpty();
                MDC.remove(RequestId.MDC_KEY);
            });
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        assertThat(appender.list).singleElement().satisfies(evento -> {
            assertThat(evento.getKeyValuePairs()).extracting(campo -> campo.key)
                    .containsExactly("auditEventId", "requestId", "action", "resourceType", "resourceId");
            assertThat(evento.getKeyValuePairs()).extracting(campo -> campo.value)
                    .containsExactly(eventoId, REQUEST_ID, "acao", "tipo", "id");
        });
    }

    @Test
    void naoRegistraLogDeSucessoQuandoTransacaoReverte() throws SQLException {
        when(repository.save(any())).thenAnswer(invocacao -> invocacao.getArgument(0));
        Logger logger = (Logger) LoggerFactory.getLogger(AuditoriaService.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            emTransacao(status -> {
                service().registrar(null, "acao", "tipo", "id", null, null, "SUCESSO");
                status.setRollbackOnly();
            });
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        verify(repository).save(any());
        assertThat(appender.list).isEmpty();
    }

    private void emTransacao(Consumer<TransactionStatus> acao) throws SQLException {
        DataSource fonte = mock(DataSource.class);
        when(fonte.getConnection()).thenReturn(mock(Connection.class));
        var transacao = new TransactionTemplate(new DataSourceTransactionManager(fonte));
        transacao.executeWithoutResult(acao);
    }

    private AuditoriaService service() {
        return new AuditoriaService(repository, Clock.fixed(AGORA, ZoneOffset.UTC));
    }

    private EventoAuditoria eventoGravado() {
        var captor = ArgumentCaptor.forClass(EventoAuditoria.class);
        verify(repository).save(captor.capture());
        return captor.getValue();
    }
}
