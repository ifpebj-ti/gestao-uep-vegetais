package com.gestao.uep.services;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class TokenServiceTest {

    private static final String SECRET = "segredo-de-teste-com-tamanho-suficiente";

    private TokenService tokenService;

    @BeforeEach
    void setUp() {
        tokenService = new TokenService();
        ReflectionTestUtils.setField(tokenService, "secret", SECRET);
    }

    @Test
    void deveGerarTokenComSubjectDoUsuario() {
        Usuario usuario = usuarioComum();

        String token = tokenService.gerarToken(usuario);

        assertThat(JWT.decode(token).getSubject()).isEqualTo(usuario.getId().toString());
        assertThat(tokenService.validarToken(token)).isEqualTo(usuario.getId().toString());
        assertThat(JWT.decode(token).getClaim("nome").asString())
                .isEqualTo(usuario.getNome());
        assertThat(JWT.decode(token).getClaim("role").asString())
                .isEqualTo(UsuarioRole.USUARIO.name());
        assertThat(JWT.decode(token).getClaim("uep").isMissing()).isTrue();
    }

    @Test
    void deveGerarTokenComClaimUepQuandoPresenteNoUsuario() {
        Usuario professor = new Usuario(
                UUID.randomUUID(),
                "Carlos",
                "carlos@belojardim.ifpe.edu.br",
                "hash",
                null,
                UsuarioRole.PROFESSOR,
                true
        );
        professor.alterarUep("fruticultura");

        String token = tokenService.gerarToken(professor);

        assertThat(JWT.decode(token).getClaim("uep").asString()).isEqualTo("fruticultura");
        assertThat(JWT.decode(token).getClaim("role").asString()).isEqualTo("PROFESSOR");
    }

    @Test
    void deveIncluirObrigatoriedadeDeTrocaInicialNoToken() {
        Usuario usuario = usuarioComum();
        usuario.exigirTrocaSenhaInicial();

        String token = tokenService.gerarToken(usuario);

        assertThat(JWT.decode(token).getClaim("trocaSenhaObrigatoria").asBoolean()).isTrue();
    }

    @Test
    void deveRejeitarTokenAssinadoComOutroSegredo() {
        String token = JWT.create()
                .withIssuer("gestao-uep-api")
                .withSubject("maria@ifpe.edu.br")
                .withExpiresAt(Instant.now().plusSeconds(60))
                .sign(Algorithm.HMAC256("outro-segredo"));

        assertThat(tokenService.validarToken(token)).isEmpty();
    }

    @Test
    void deveRejeitarTokenExpirado() {
        String token = JWT.create()
                .withIssuer("gestao-uep-api")
                .withSubject("maria@ifpe.edu.br")
                .withExpiresAt(Instant.now().minusSeconds(60))
                .sign(Algorithm.HMAC256(SECRET));

        assertThat(tokenService.validarToken(token)).isEmpty();
    }

    @Test
    void deveRejeitarTokenComIssuerInvalido() {
        String token = JWT.create()
                .withIssuer("issuer-invalido")
                .withSubject("maria@ifpe.edu.br")
                .withExpiresAt(Instant.now().plusSeconds(60))
                .sign(Algorithm.HMAC256(SECRET));

        assertThat(tokenService.validarToken(token)).isEmpty();
    }

    private Usuario usuarioComum() {
        return new Usuario(
                UUID.randomUUID(),
                "Maria",
                "maria@ifpe.edu.br",
                "hash",
                null,
                UsuarioRole.USUARIO,
                true
        );
    }
}
