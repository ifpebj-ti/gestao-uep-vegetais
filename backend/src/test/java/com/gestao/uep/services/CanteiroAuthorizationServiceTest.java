package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CanteiroAuthorizationServiceTest {

    @Mock
    private CanteiroResponsavelRepository responsavelRepository;

    @Test
    void professorPodeEditarCanteiroDaPropriaUep() {
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeEditar(canteiro, professor)).isTrue();
    }

    @Test
    void alunoResponsavelPodeEditarSeuCanteiro() {
        Usuario aluno = usuario("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-01", aluno.getId()))
                .thenReturn(true);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeEditar(canteiro, aluno)).isTrue();
    }

    @Test
    void alunoResponsavelPodeLerSeuHistorico() {
        Usuario aluno = usuario("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-01", aluno.getId()))
                .thenReturn(true);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        org.assertj.core.api.Assertions.assertThatCode(() -> service.exigirLeitura(canteiro, aluno))
                .doesNotThrowAnyException();
    }

    @Test
    void alunoNaoResponsavelNaoPodeEditarNemLer() {
        Usuario aluno = usuario("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-01", aluno.getId()))
                .thenReturn(false);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeEditar(canteiro, aluno)).isFalse();
        assertThatThrownBy(() -> service.exigirLeitura(canteiro, aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void professorSoPodeLerCanteiroDaPropriaUep() {
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Canteiro olericultura = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        Canteiro fruticultura = new Canteiro("c-02", "C02", "Fruticultura", "fruticultura");
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeLer(olericultura, professor)).isTrue();
        assertThat(service.podeLer(fruticultura, professor)).isFalse();
        assertThat(service.podeEditar(fruticultura, professor)).isFalse();
    }

    @Test
    void professorSemUepNaoRecebeAcessoOperacional() {
        Usuario professor = usuarioSemUep("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeLer(canteiro, professor)).isFalse();
    }

    @Test
    void adminPodeAcessarQualquerUep() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "fruticultura");
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeEditar(canteiro, admin)).isTrue();
        assertThat(service.eAdmin(admin)).isTrue();
    }

    @Test
    void professorNaoPodeVincularAlunoComVinculoExclusivoEmOutraUep() {
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        when(responsavelRepository.existsByUsuarioId(aluno.getId())).thenReturn(true);
        when(responsavelRepository.existsByUsuarioIdAndUep(aluno.getId(), "olericultura"))
                .thenReturn(false);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeVincularAluno(canteiro, aluno, professor)).isFalse();
    }

    private Usuario usuario(String email, UsuarioRole role) {
        Usuario usuario = usuarioSemUep(email, role);
        if (role == UsuarioRole.PROFESSOR) {
            usuario.alterarUep("olericultura");
        }
        return usuario;
    }

    private Usuario usuarioSemUep(String email, UsuarioRole role) {
        Usuario usuario = new Usuario("Pessoa", email, "hash", role);
        try {
            var campoId = Usuario.class.getDeclaredField("id");
            campoId.setAccessible(true);
            campoId.set(usuario, UUID.randomUUID());
        } catch (ReflectiveOperationException erro) {
            throw new AssertionError(erro);
        }
        return usuario;
    }
}
