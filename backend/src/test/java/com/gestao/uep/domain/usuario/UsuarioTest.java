package com.gestao.uep.domain.usuario;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class UsuarioTest {

    @Test
    void deveConcederApenasPermissaoDeUsuarioParaUsuarioComum() {
        Usuario usuario = new Usuario(
                "Maria",
                "maria@ifpe.edu.br",
                "hash",
                UsuarioRole.USUARIO
        );

        assertThat(usuario.getAuthorities())
                .extracting(authority -> authority.getAuthority())
                .containsExactly("ROLE_USUARIO");
    }

    @Test
    void deveConcederPermissoesDeAdministradorEUsuarioParaAdministrador() {
        Usuario usuario = new Usuario(
                "Admin",
                "admin@ifpe.edu.br",
                "hash",
                UsuarioRole.ADMIN
        );

        assertThat(usuario.getAuthorities())
                .extracting(authority -> authority.getAuthority())
                .containsExactly("ROLE_ADMIN", "ROLE_USUARIO");
    }

    @Test
    void deveUsarEmailComoNomeDeUsuario() {
        Usuario usuario = new Usuario(
                "Maria",
                "maria@ifpe.edu.br",
                "hash",
                UsuarioRole.USUARIO
        );

        assertThat(usuario.getUsername()).isEqualTo("maria@ifpe.edu.br");
        assertThat(usuario.getPassword()).isEqualTo("hash");
    }

    @Test
    void novoProfessorNaoRecebeOlericulturaAutomaticamenteSemUepAtribuida() {
        Usuario professor = new Usuario(
                "Docente",
                "docente@belojardim.ifpe.edu.br",
                "hash",
                UsuarioRole.PROFESSOR
        );
        Usuario professorNaoVerificado = new Usuario(
                "Docente Novo",
                "docente.novo@belojardim.ifpe.edu.br",
                "hash",
                UsuarioRole.PROFESSOR,
                false
        );

        assertThat(professor.getUep()).isNull();
        assertThat(professorNaoVerificado.getUep()).isNull();
    }

    @Test
    void alterarUepAceitaSomenteValoresValidos() {
        Usuario professor = new Usuario(
                "Docente",
                "docente@belojardim.ifpe.edu.br",
                "hash",
                UsuarioRole.PROFESSOR
        );

        professor.alterarUep("fruticultura");
        assertThat(professor.getUep()).isEqualTo("fruticultura");

        professor.alterarUep("olericultura");
        assertThat(professor.getUep()).isEqualTo("olericultura");

        assertThatThrownBy(() -> professor.alterarUep("invalida"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> professor.alterarUep(null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void trocaInicialDeSenhaRevogaSessoesELiberaConta() {
        Usuario usuario = new Usuario("Admin", "admin@belojardim.ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        usuario.exigirTrocaSenhaInicial();

        assertThat(usuario.isTrocaSenhaObrigatoria()).isTrue();
        usuario.concluirTrocaSenhaInicial("novo-hash");

        assertThat(usuario.isTrocaSenhaObrigatoria()).isFalse();
        assertThat(usuario.getPassword()).isEqualTo("novo-hash");
        assertThat(usuario.getVersaoSessao()).isEqualTo(1);
    }
}
