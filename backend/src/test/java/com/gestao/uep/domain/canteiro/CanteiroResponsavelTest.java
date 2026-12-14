package com.gestao.uep.domain.canteiro;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class CanteiroResponsavelTest {

    @Test
    void associaCanteiroUsuarioEOrdem() {
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro 01");
        Usuario usuario = new Usuario(
                UUID.fromString("8e4f4c3f-8d9e-4e4d-9d31-9f49f4656d10"),
                "Ana", "ana@uep.br", "hash", null, UsuarioRole.ALUNO, true);

        CanteiroResponsavel responsavel = new CanteiroResponsavel(canteiro, usuario, (short) 2);

        assertThat(responsavel.getCanteiro()).isSameAs(canteiro);
        assertThat(responsavel.getUsuario()).isSameAs(usuario);
        assertThat(responsavel.getOrdem()).isEqualTo((short) 2);
    }
}
