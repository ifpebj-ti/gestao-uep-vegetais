package com.gestao.uep.services;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RateLimitServiceTest {

    @Test
    void usaXForwardedForApenasQuandoOrigemEstaNaListaDeProxiesConfiaveis() {
        RateLimitService service = new RateLimitService(mock(JdbcTemplate.class), "segredo-de-teste", "10.0.0.0/8");
        HttpServletRequest trustedRequest = mock(HttpServletRequest.class);
        when(trustedRequest.getRemoteAddr()).thenReturn("10.0.4.12");
        when(trustedRequest.getHeader("X-Forwarded-For")).thenReturn("198.51.100.42");

        assertThat(service.clientIp(trustedRequest)).isEqualTo("198.51.100.42");

        HttpServletRequest untrustedRequest = mock(HttpServletRequest.class);
        when(untrustedRequest.getRemoteAddr()).thenReturn("203.0.113.7");
        when(untrustedRequest.getHeader("X-Forwarded-For")).thenReturn("198.51.100.42");

        assertThat(service.clientIp(untrustedRequest)).isEqualTo("203.0.113.7");
    }

    @Test
    void ignoraXForwardedForComMaisDeUmEndereco() {
        RateLimitService service = new RateLimitService(mock(JdbcTemplate.class), "segredo-de-teste", "10.0.0.0/8");
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("10.0.4.12");
        when(request.getHeader("X-Forwarded-For")).thenReturn("198.51.100.42, 10.0.4.2");

        assertThat(service.clientIp(request)).isEqualTo("10.0.4.12");
    }

    @Test
    void retornaTempoDoBloqueioProgressivoEmVezDoFimDaJanelaDeTentativas() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        RateLimitService service = new RateLimitService(jdbc, "segredo-de-teste", "10.0.0.0/8");
        Instant lockedUntil = Instant.now().plusSeconds(70);
        doAnswer(invocation -> {
            RowMapper<?> mapper = invocation.getArgument(1);
            ResultSet result = mock(ResultSet.class);
            when(result.getTimestamp("window_started_at"))
                    .thenReturn(Timestamp.from(Instant.now().minusSeconds(60)));
            when(result.getInt("request_count")).thenReturn(1);
            when(result.getTimestamp("locked_until")).thenReturn(Timestamp.from(lockedUntil));
            return mapper.mapRow(result, 0);
        }).when(jdbc).queryForObject(anyString(), any(RowMapper.class), any(Object[].class));

        assertThatThrownBy(() -> service.requireAllowed("auth-login", "203.0.113.2", 10,
                Duration.ofMinutes(15)))
                .isInstanceOfSatisfying(RateLimitExceededException.class,
                        exception -> assertThat(exception.getRetryAfterSeconds()).isBetween(65L, 70L));
    }

    @Test
    void loginBemSucedidoLimpaFalhasELockoutPersistidos() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        RateLimitService service = new RateLimitService(jdbc, "segredo-de-teste", "10.0.0.0/8");

        service.recordLoginSuccess("maria@discente.ifpe.edu.br");

        verify(jdbc).update(org.mockito.ArgumentMatchers.contains("failed_attempts = 0"), anyString());
    }
}
