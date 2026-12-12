package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CanteiroAuthorizationServiceTest {

    @Mock
    private CanteiroResponsavelRepository responsavelRepository;

    @Mock
    private QuadraPomarResponsavelRepository quadraResponsavelRepository;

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
    void adminNaoPossuiAcessoPedagogicoEmCanteiros() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "fruticultura");
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.eAdmin(admin)).isTrue();
        assertThat(service.eProfessor(admin)).isFalse();
        assertThat(service.podeLer(canteiro, admin)).isFalse();
        assertThat(service.podeEditar(canteiro, admin)).isFalse();
        assertThatThrownBy(() -> service.exigirLeitura(canteiro, admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEdicao(canteiro, admin))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void professorNaoPodeVincularAlunoComVinculoExclusivoEmOutraUep() {
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        when(responsavelRepository.existsByUsuarioIdAndUepNot(aluno.getId(), "olericultura"))
                .thenReturn(true);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(
                responsavelRepository,
                new AlunoUepVinculoService(responsavelRepository, quadraResponsavelRepository)
        );

        assertThat(service.podeVincularAluno(canteiro, aluno, professor)).isFalse();
    }

    @Test
    void bloqueiaVinculoEmOlericulturaParaAlunoJaVinculadoNaFruticultura() {
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        when(responsavelRepository.existsByUsuarioIdAndUepNot(aluno.getId(), "olericultura")).thenReturn(false);
        when(quadraResponsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(aluno.getId())).thenReturn(true);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(
                responsavelRepository,
                new AlunoUepVinculoService(responsavelRepository, quadraResponsavelRepository)
        );

        assertThat(service.podeVincularAluno(canteiro, aluno, professor)).isFalse();
        assertThat(service.podeVincularAluno(canteiro, aluno, admin)).isFalse();
    }

    @Test
    void exigirAdministracaoPermiteApenasProfessorDaPropriaUepENegaAdmin() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario profOlericultura = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profFruticultura = usuarioComUep("prof.fr@ifpe.edu.br", UsuarioRole.PROFESSOR, "fruticultura");
        Usuario profSemUep = usuarioSemUep("prof.sem@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro olericultura = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        Canteiro fruticultura = new Canteiro("p-01", "P01", "Fruticultura", "fruticultura");
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThatCode(() -> service.exigirAdministracao(olericultura, profOlericultura)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirAdministracao(fruticultura, profFruticultura)).doesNotThrowAnyException();

        assertThatThrownBy(() -> service.exigirAdministracao(olericultura, admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAdministracao(fruticultura, admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAdministracao(fruticultura, profOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAdministracao(olericultura, profFruticultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAdministracao(olericultura, profSemUep))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAdministracao(olericultura, aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void exigirModeloRespeitaIsolamentoPorUepENegaAdmin() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario profOlericultura = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profFruticultura = usuarioComUep("prof.fr@ifpe.edu.br", UsuarioRole.PROFESSOR, "fruticultura");
        Usuario profSemUep = usuarioSemUep("prof.sem@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        ModeloCultivo modeloOlericultura = modelo("olericultura");
        ModeloCultivo modeloFruticultura = modelo("fruticultura");
        ModeloCultivo modeloSemUep = modelo(null);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThatCode(() -> service.exigirModelo(modeloOlericultura, profOlericultura)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirModelo(modeloFruticultura, profFruticultura)).doesNotThrowAnyException();

        assertThatThrownBy(() -> service.exigirModelo(modeloOlericultura, admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirModelo(modeloFruticultura, admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirModelo(modeloFruticultura, profOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirModelo(modeloOlericultura, profFruticultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirModelo(modeloOlericultura, profSemUep))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirModelo(modeloSemUep, profOlericultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirModelo(modeloOlericultura, aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void uepParaCriacaoNegaAdminEIgnoraPayloadForjadoDoProfessor() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario profOlericultura = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profSemUep = usuarioSemUep("prof.sem@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThatThrownBy(() -> service.uepParaCriacao(admin, "fruticultura"))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.uepParaCriacao(admin, "olericultura"))
                .isInstanceOf(AccessDeniedException.class);

        assertThat(service.uepParaCriacao(profOlericultura, "fruticultura")).isEqualTo("olericultura");
        assertThat(service.uepParaCriacao(profOlericultura, null)).isEqualTo("olericultura");

        assertThatThrownBy(() -> service.uepParaCriacao(profSemUep, "olericultura"))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.uepParaCriacao(aluno, "olericultura"))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void uepsDoAlunoDerivaExclusivamenteDosVinculosPersistidos() {
        Usuario alunoVinculado = usuarioSemUep("aluno1@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Usuario alunoSemVinculo = usuarioSemUep("aluno2@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        when(responsavelRepository.findUepsByUsuarioId(alunoVinculado.getId()))
                .thenReturn(List.of("olericultura"));
        when(responsavelRepository.findUepsByUsuarioId(alunoSemVinculo.getId()))
                .thenReturn(List.of());
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.uepsDoAluno(alunoVinculado)).containsExactly("olericultura");
        assertThat(service.uepsDoAluno(alunoSemVinculo)).isEmpty();
        assertThat(service.uepsDoAluno(professor)).isEmpty();
        assertThat(service.uepsDoAluno(null)).isEmpty();
    }

    @Test
    void alunoComVinculoEmUmCanteiroNaoAcessaOutroUuidDaMesmaUep() {
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro vinculado = new Canteiro("c-01", "C01", "Vinculado", "olericultura");
        Canteiro naoVinculado = new Canteiro("c-02", "C02", "Outro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-01", aluno.getId())).thenReturn(true);
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-02", aluno.getId())).thenReturn(false);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeLer(vinculado, aluno)).isTrue();
        assertThat(service.podeEditar(vinculado, aluno)).isTrue();
        assertThat(service.podeLer(naoVinculado, aluno)).isFalse();
        assertThat(service.podeEditar(naoVinculado, aluno)).isFalse();
        assertThatThrownBy(() -> service.exigirLeitura(naoVinculado, aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEdicao(naoVinculado, aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void aprovacaoDocentePermiteApenasProfessorDaMesmaUepENegaAdminAlunoEOutraUep() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario profOlericultura = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profFruticultura = usuarioComUep("prof.fr@ifpe.edu.br", UsuarioRole.PROFESSOR, "fruticultura");
        Usuario profSemUep = usuarioSemUep("prof.sem@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario profSemId = new Usuario("Sem ID", "semid@ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);
        profSemId.alterarUep("olericultura");
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiroOlericultura = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeAprovarDocente(canteiroOlericultura, profOlericultura)).isTrue();
        assertThatCode(() -> service.exigirAprovacaoDocente(canteiroOlericultura, profOlericultura))
                .doesNotThrowAnyException();

        assertThat(service.podeAprovarDocente(canteiroOlericultura, admin)).isFalse();
        assertThat(service.podeAprovarDocente(canteiroOlericultura, profFruticultura)).isFalse();
        assertThat(service.podeAprovarDocente(canteiroOlericultura, profSemUep)).isFalse();
        assertThat(service.podeAprovarDocente(canteiroOlericultura, profSemId)).isFalse();
        assertThat(service.podeAprovarDocente(canteiroOlericultura, aluno)).isFalse();

        assertThatThrownBy(() -> service.exigirAprovacaoDocente(canteiroOlericultura, admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAprovacaoDocente(canteiroOlericultura, profFruticultura))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAprovacaoDocente(canteiroOlericultura, aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void entregaPermiteApenasAlunoResponsavel() {
        Usuario alunoResp = usuarioSemUep("aluno1@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Usuario alunoOutro = usuarioSemUep("aluno2@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Usuario professor = usuario("prof@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-01", alunoResp.getId())).thenReturn(true);
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-01", alunoOutro.getId())).thenReturn(false);
        CanteiroAuthorizationService service = new CanteiroAuthorizationService(responsavelRepository);

        assertThat(service.podeEntregar(canteiro, alunoResp)).isTrue();
        assertThatCode(() -> service.exigirEntrega(canteiro, alunoResp)).doesNotThrowAnyException();

        assertThat(service.podeEntregar(canteiro, alunoOutro)).isFalse();
        assertThat(service.podeEntregar(canteiro, professor)).isFalse();
        assertThat(service.podeEntregar(canteiro, admin)).isFalse();
        assertThatThrownBy(() -> service.exigirEntrega(canteiro, professor))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEntrega(canteiro, admin))
                .isInstanceOf(AccessDeniedException.class);
    }

    private ModeloCultivo modelo(String uep) {
        ModeloCultivo modelo = new ModeloCultivo();
        modelo.setUep(uep);
        return modelo;
    }

    private Usuario usuarioComUep(String email, UsuarioRole role, String uep) {
        Usuario usuario = usuarioSemUep(email, role);
        usuario.alterarUep(uep);
        return usuario;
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
