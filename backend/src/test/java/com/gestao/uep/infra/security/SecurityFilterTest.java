package com.gestao.uep.infra.security;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.TokenService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SecurityFilterTest {

    @Mock
    private TokenService tokenService;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private HttpServletRequest request;

    @Mock
    private HttpServletResponse response;

    @Mock
    private FilterChain filterChain;

    private SecurityFilter securityFilter;

    @BeforeEach
    void setUp() {
        securityFilter = new SecurityFilter(tokenService, usuarioRepository);
        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void deveContinuarSemAutenticarQuandoHeaderNaoExiste() throws ServletException, IOException {
        when(request.getHeader("Authorization")).thenReturn(null);

        securityFilter.doFilter(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test
    void deveAutenticarUsuarioQuandoTokenEhValido() throws ServletException, IOException {
        UUID usuarioId = UUID.randomUUID();
        Usuario usuario = new Usuario(
                usuarioId,
                "Maria",
                "maria@ifpe.edu.br",
                "hash",
                null,
                UsuarioRole.USUARIO,
                true
        );
        when(request.getHeader("Authorization")).thenReturn("Bearer token-valido");
        when(tokenService.validarSessao("token-valido"))
                .thenReturn(Optional.of(new TokenService.Sessao(usuarioId, usuario.getVersaoSessao())));
        when(usuarioRepository.findById(usuarioId)).thenReturn(Optional.of(usuario));

        securityFilter.doFilter(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertThat(authentication).isNotNull();
        assertThat(authentication.isAuthenticated()).isTrue();
        assertThat(authentication.getPrincipal()).isEqualTo(usuario);
        assertThat(authentication.getAuthorities())
                .extracting(authority -> authority.getAuthority())
                .containsExactly("ROLE_USUARIO");
    }

    @Test
    void ignoraRoleEUepDoJwtEUsaUsuarioCarregadoDoBanco() throws ServletException, IOException {
        UUID usuarioId = UUID.randomUUID();
        Usuario professor = new Usuario(
                usuarioId,
                "Maria",
                "maria@docente.ifpe.edu.br",
                "hash",
                null,
                UsuarioRole.PROFESSOR,
                true
        );
        professor.alterarUep("olericultura");

        String secret = "segredo-de-teste-para-assinatura-jwt-32-bytes";
        TokenService tokenServiceReal = new TokenService();
        ReflectionTestUtils.setField(tokenServiceReal, "secret", secret);
        SecurityFilter filtroComJwtReal = new SecurityFilter(tokenServiceReal, usuarioRepository);
        String token = JWT.create()
                .withIssuer("gestao-uep-api")
                .withSubject(usuarioId.toString())
                .withClaim("versaoSessao", professor.getVersaoSessao())
                .withClaim("role", UsuarioRole.ADMIN.name())
                .withClaim("uep", "fruticultura")
                .withExpiresAt(Instant.now().plusSeconds(300))
                .sign(Algorithm.HMAC256(secret));
        when(request.getHeader(HttpHeaders.AUTHORIZATION)).thenReturn("Bearer " + token);
        when(usuarioRepository.findById(usuarioId)).thenReturn(Optional.of(professor));

        filtroComJwtReal.doFilter(request, response, filterChain);

        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertThat(authentication).isNotNull();
        assertThat(authentication.getPrincipal()).isSameAs(professor);
        assertThat(authentication.getAuthorities())
                .extracting(authority -> authority.getAuthority())
                .containsExactly("ROLE_PROFESSOR");
        verify(filterChain).doFilter(request, response);
    }

    @Test
    void deveContinuarSemAutenticarQuandoTokenEhInvalido() throws ServletException, IOException {
        when(request.getHeader("Authorization")).thenReturn("Bearer token-invalido");
        when(tokenService.validarSessao("token-invalido")).thenReturn(Optional.empty());

        securityFilter.doFilter(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test
    void deveRejeitarAutenticacaoQuandoVersaoSessaoNaoCorrespondeAposRevogacaoOuLogout() throws ServletException, IOException {
        UUID usuarioId = UUID.randomUUID();
        Usuario usuario = new Usuario(
                usuarioId,
                "Maria",
                "maria@ifpe.edu.br",
                "hash",
                null,
                UsuarioRole.USUARIO,
                true
        );
        usuario.revogarSessao(); // versaoSessao = 1

        when(request.getHeader("Authorization")).thenReturn("Bearer token-antigo");
        // Token emitido antes do logout com versao 0
        when(tokenService.validarSessao("token-antigo"))
                .thenReturn(Optional.of(new TokenService.Sessao(usuarioId, 0L)));
        when(usuarioRepository.findById(usuarioId)).thenReturn(Optional.of(usuario));

        securityFilter.doFilter(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test
    void deveRejeitarAutenticacaoQuandoUsuarioEstaDesativado() throws ServletException, IOException {
        UUID usuarioId = UUID.randomUUID();
        Usuario usuario = new Usuario(
                usuarioId,
                "Maria",
                "maria@ifpe.edu.br",
                "hash",
                null,
                UsuarioRole.USUARIO,
                true
        );
        usuario.desativar(); // ativo = false

        when(request.getHeader("Authorization")).thenReturn("Bearer token-valido");
        when(tokenService.validarSessao("token-valido"))
                .thenReturn(Optional.of(new TokenService.Sessao(usuarioId, usuario.getVersaoSessao())));
        when(usuarioRepository.findById(usuarioId)).thenReturn(Optional.of(usuario));

        securityFilter.doFilter(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }
}
