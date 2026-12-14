package com.gestao.uep.controllers;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.MfaCodeDTO;
import com.gestao.uep.domain.usuario.dto.MfaSetupDTO;
import com.gestao.uep.domain.usuario.dto.MfaStatusDTO;
import com.gestao.uep.domain.usuario.dto.MfaVerifyLoginDTO;
import com.gestao.uep.services.AuditoriaService;
import com.gestao.uep.services.EmailInstitucionalService;
import com.gestao.uep.services.EmailService;
import com.gestao.uep.services.EmailVerificationTokenService;
import com.gestao.uep.services.GoogleIdentityService;
import com.gestao.uep.services.MfaService;
import com.gestao.uep.services.RateLimitExceededException;
import com.gestao.uep.services.RateLimitService;
import com.gestao.uep.services.TokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionOperations;

import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthControllerMfaAndRateLimitTest {

    @Mock private AuthenticationManager authenticationManager;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private TokenService tokenService;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private EmailInstitucionalService emailInstitucionalService;
    @Mock private EmailVerificationTokenService verificationTokenService;
    @Mock private EmailService emailService;
    @Mock private GoogleIdentityService googleIdentityService;
    @Mock private RateLimitService rateLimitService;
    @Mock private AuditoriaService auditoria;
    @Mock private TransactionOperations transacoes;
    @Mock private MfaService mfaService;

    private AuthController controller;
    private Usuario usuario;

    @BeforeEach
    void setUp() {
        controller = new AuthController(
                authenticationManager,
                usuarioRepository,
                tokenService,
                passwordEncoder,
                emailInstitucionalService,
                verificationTokenService,
                emailService,
                googleIdentityService,
                rateLimitService,
                auditoria,
                transacoes,
                mfaService
        );
        usuario = new Usuario(UUID.randomUUID(), "Prof", "prof@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
    }

    @Test
    void deveCobrirEndpointsMfaDoAuthController() {
        // verify-login válido e inválido
        when(mfaService.verificarDesafio("tok-ok", "123456")).thenReturn(usuario);
        when(tokenService.gerarToken(usuario)).thenReturn("jwt-123");
        ResponseEntity<?> ok = controller.verificarSegundoFatorNoLogin(new MfaVerifyLoginDTO("tok-ok", "123456"));
        assertEquals(HttpStatus.OK, ok.getStatusCode());

        when(mfaService.verificarDesafio("tok-bad", "000000")).thenReturn(null);
        ResponseEntity<?> bad = controller.verificarSegundoFatorNoLogin(new MfaVerifyLoginDTO("tok-bad", "000000"));
        assertEquals(HttpStatus.UNAUTHORIZED, bad.getStatusCode());

        // status
        when(mfaService.status(usuario.getId())).thenReturn(new MfaStatusDTO(false));
        assertEquals(HttpStatus.OK, controller.statusMfa(usuario).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, controller.statusMfa(null).getStatusCode());

        // setup ok e conflict
        when(mfaService.iniciarConfiguracao(usuario.getId()))
                .thenReturn(new MfaSetupDTO("SECRET", "otpauth://...", "<svg/>"))
                .thenThrow(new IllegalStateException("Já ativo"));
        assertEquals(HttpStatus.OK, controller.iniciarConfiguracaoMfa(usuario).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, controller.iniciarConfiguracaoMfa(usuario).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, controller.iniciarConfiguracaoMfa(null).getStatusCode());

        // enable ok, bad request, conflict
        when(mfaService.ativar(usuario.getId(), "123456")).thenReturn(List.of("AAAA-BBBB-CCCC-DDDD"));
        when(mfaService.ativar(usuario.getId(), "bad")).thenThrow(new IllegalArgumentException("Inválido"));
        when(mfaService.ativar(usuario.getId(), "conflict")).thenThrow(new IllegalStateException("Conflito"));
        assertEquals(HttpStatus.OK, controller.ativarMfa(usuario, new MfaCodeDTO("123456")).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, controller.ativarMfa(usuario, new MfaCodeDTO("bad")).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, controller.ativarMfa(usuario, new MfaCodeDTO("conflict")).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, controller.ativarMfa(null, new MfaCodeDTO("123456")).getStatusCode());

        // disable ok, unauthorized, conflict
        doNothing().when(mfaService).desativar(usuario.getId(), "123456");
        doThrow(new IllegalArgumentException("Inválido")).when(mfaService).desativar(usuario.getId(), "bad");
        doThrow(new IllegalStateException("Inativo")).when(mfaService).desativar(usuario.getId(), "conflict");
        assertEquals(HttpStatus.OK, controller.desativarMfa(usuario, new MfaCodeDTO("123456")).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, controller.desativarMfa(usuario, new MfaCodeDTO("bad")).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, controller.desativarMfa(usuario, new MfaCodeDTO("conflict")).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, controller.desativarMfa(null, new MfaCodeDTO("123456")).getStatusCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void deveCobrirRateLimitServiceRequireAllowedERecordLoginFailure() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        RateLimitService service = new RateLimitService(jdbc, "test-secret-key-for-hmac-32chars!", "");

        ResultSet rsAllowed = mock(ResultSet.class);
        when(rsAllowed.getTimestamp("window_started_at")).thenReturn(Timestamp.from(Instant.now()));
        when(rsAllowed.getInt("request_count")).thenReturn(1);
        when(rsAllowed.getTimestamp("locked_until")).thenReturn(null);

        when(jdbc.queryForObject(anyString(), any(RowMapper.class), any(), any(), any(), any(), any()))
                .thenAnswer(inv -> ((RowMapper<?>) inv.getArgument(1)).mapRow(rsAllowed, 0));

        assertDoesNotThrow(() -> service.requireAllowed("login", "127.0.0.1", "user@ifpe.edu.br", 10, 5, Duration.ofMinutes(1)));

        // Excedeu limite
        ResultSet rsExceeded = mock(ResultSet.class);
        when(rsExceeded.getTimestamp("window_started_at")).thenReturn(Timestamp.from(Instant.now()));
        when(rsExceeded.getInt("request_count")).thenReturn(11);
        when(rsExceeded.getTimestamp("locked_until")).thenReturn(null);
        when(jdbc.queryForObject(anyString(), any(RowMapper.class), any(), any(), any(), any(), any()))
                .thenAnswer(inv -> ((RowMapper<?>) inv.getArgument(1)).mapRow(rsExceeded, 0));

        assertThrows(RateLimitExceededException.class, () ->
                service.requireAllowed("login", "", 10, Duration.ofMinutes(1)));

        // Bloqueado por lockUntil
        ResultSet rsLocked = mock(ResultSet.class);
        when(rsLocked.getTimestamp("window_started_at")).thenReturn(Timestamp.from(Instant.now()));
        when(rsLocked.getInt("request_count")).thenReturn(1);
        when(rsLocked.getTimestamp("locked_until")).thenReturn(Timestamp.from(Instant.now().plusSeconds(120)));
        when(jdbc.queryForObject(anyString(), any(RowMapper.class), any(), any(), any(), any(), any()))
                .thenAnswer(inv -> ((RowMapper<?>) inv.getArgument(1)).mapRow(rsLocked, 0));

        assertThrows(RateLimitExceededException.class, () ->
                service.requireAllowed("login", "127.0.0.1", 10, Duration.ofMinutes(1)));

        // recordLoginFailure bloqueando após 5 tentativas
        ResultSet rsFail = mock(ResultSet.class);
        when(rsFail.getInt("failed_attempts")).thenReturn(5);
        when(rsFail.getTimestamp("locked_until")).thenReturn(Timestamp.from(Instant.now().plusSeconds(60)));
        when(jdbc.queryForObject(anyString(), any(RowMapper.class), any(), any(), any(), any(), any()))
                .thenAnswer(inv -> ((RowMapper<?>) inv.getArgument(1)).mapRow(rsFail, 0));

        assertThrows(RateLimitExceededException.class, () -> service.recordLoginFailure("user@ifpe.edu.br"));
    }
}
