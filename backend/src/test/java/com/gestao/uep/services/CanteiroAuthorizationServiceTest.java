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

    private CanteiroAuthorizationService novoServico() {
        return new CanteiroAuthorizationService(
                responsavelRepository,
                new AlunoUepVinculoService(responsavelRepository, quadraResponsavelRepository)
        );
    }

    @Test
    void qualquerProfessorAtivoDeOlericulturaPodeLerEGerenciarCanteirosDaUep() {
        Usuario professorA = usuario("prof.a@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario professorB = usuario("prof.b@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.podeLer(canteiro, professorA)).isTrue();
        assertThat(service.podeEditar(canteiro, professorA)).isTrue();
        assertThat(service.podeLer(canteiro, professorB)).isTrue();
        assertThat(service.podeEditar(canteiro, professorB)).isTrue();
        assertThatCode(() -> service.exigirLeituraOlericultura(professorA)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirGestaoOlericultura(professorA)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirLeituraOlericultura(professorB)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirGestaoOlericultura(professorB)).doesNotThrowAnyException();
    }

    @Test
    void alunoResponsavelPodeEditarSeuCanteiro() {
        Usuario aluno = usuario("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrue("c-01", aluno.getId()))
                .thenReturn(true);
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.podeEditar(canteiro, aluno)).isTrue();
    }

    @Test
    void alunoResponsavelPodeLerSeuHistorico() {
        Usuario aluno = usuario("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrue("c-01", aluno.getId()))
                .thenReturn(true);
        CanteiroAuthorizationService service = novoServico();

        assertThatCode(() -> service.exigirLeitura(canteiro, aluno))
                .doesNotThrowAnyException();
    }

    @Test
    void alunoNaoResponsavelNaoPodeEditarNemLerFicha() {
        Usuario aluno = usuario("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrue("c-01", aluno.getId()))
                .thenReturn(false);
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.podeEditar(canteiro, aluno)).isFalse();
        assertThatThrownBy(() -> service.exigirLeitura(canteiro, aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void professorSoPodeLerCanteiroDaPropriaUep() {
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Canteiro olericultura = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        Canteiro fruticultura = new Canteiro("c-02", "C02", "Fruticultura", "fruticultura");
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.podeLer(olericultura, professor)).isTrue();
        assertThat(service.podeLer(fruticultura, professor)).isFalse();
        assertThat(service.podeEditar(fruticultura, professor)).isFalse();
    }

    @Test
    void professorSemUepNaoRecebeAcessoOperacional() {
        Usuario professor = usuarioSemUep("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.podeLer(canteiro, professor)).isFalse();
        assertThatThrownBy(() -> service.exigirLeituraOlericultura(professor))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirGestaoOlericultura(professor))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void adminNaoPossuiAcessoAUepsEmLeituraNemEscrita() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Canteiro canteiroOlericultura = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        Canteiro canteiroFruticultura = new Canteiro("p-01", "P01", "Pomar", "fruticultura");
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.eAdmin(admin)).isTrue();
        assertThat(service.eProfessor(admin)).isFalse();
        assertThat(service.podeLer(canteiroOlericultura, admin)).isFalse();
        assertThat(service.podeLer(canteiroFruticultura, admin)).isFalse();
        assertThat(service.podeEditar(canteiroOlericultura, admin)).isFalse();
        assertThatThrownBy(() -> service.exigirLeituraOlericultura(admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirGestaoOlericultura(admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoFichaPorId("c-01", admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAdministracao(canteiroOlericultura, admin))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void contaDesabilitadaRecebeNegacaoMesmoSendoProfessorResponsavelDeOlericultura() {
        Usuario professorDesativado = usuario("prof.inativo@ifpe.edu.br", UsuarioRole.PROFESSOR);
        professorDesativado.desativar();
        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro", "olericultura");
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.eProfessorOlericultura(professorDesativado)).isFalse();
        assertThat(service.podeLer(canteiro, professorDesativado)).isFalse();
        assertThatThrownBy(() -> service.exigirLeituraOlericultura(professorDesativado))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirGestaoOlericultura(professorDesativado))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void leituraEGestaoOlericulturaRespeitamMatrizDePerfisEUep() {
        Usuario profOlA = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profOlB = usuarioComUep("prof.ol2@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profFr = usuarioComUep("prof.fr@ifpe.edu.br", UsuarioRole.PROFESSOR, "fruticultura");
        Usuario alunoOlPorUep = usuarioComUep("aluno.ol@discente.ifpe.edu.br", UsuarioRole.ALUNO, "olericultura");
        Usuario alunoOlPorVinculo = usuarioSemUep("aluno.vinc@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Usuario alunoFr = usuarioComUep("aluno.fr@discente.ifpe.edu.br", UsuarioRole.ALUNO, "fruticultura");
        Usuario alunoSemUep = usuarioSemUep("aluno.sem@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        when(responsavelRepository.existsByUsuarioIdAndUep(alunoOlPorVinculo.getId(), "olericultura"))
                .thenReturn(true);
        when(responsavelRepository.existsByUsuarioIdAndUep(alunoSemUep.getId(), "olericultura"))
                .thenReturn(false);

        CanteiroAuthorizationService service = novoServico();

        assertThatCode(() -> service.exigirLeituraOlericultura(profOlA)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirGestaoOlericultura(profOlA)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirLeituraOlericultura(profOlB)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirGestaoOlericultura(profOlB)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirLeituraOlericultura(alunoOlPorUep)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirLeituraOlericultura(alunoOlPorVinculo)).doesNotThrowAnyException();

        assertThatThrownBy(() -> service.exigirGestaoOlericultura(alunoOlPorUep))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirGestaoOlericultura(alunoOlPorVinculo))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirLeituraOlericultura(profFr))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirGestaoOlericultura(profFr))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirLeituraOlericultura(alunoFr))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirLeituraOlericultura(alunoSemUep))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void professorNaoPodeVincularAlunoComVinculoExclusivoEmOutraUep() {
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro canteiro = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        when(responsavelRepository.existsByUsuarioIdAndUepNot(aluno.getId(), "olericultura"))
                .thenReturn(true);
        CanteiroAuthorizationService service = novoServico();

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
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.podeVincularAluno(canteiro, aluno, professor)).isFalse();
        assertThat(service.podeVincularAluno(canteiro, aluno, admin)).isFalse();
    }

    @Test
    void exigirAdministracaoPermiteQualquerProfessorAtivoDaPropriaUep() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario profOlericultura = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario outroProfOlericultura = usuarioComUep("prof.ol2@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profFruticultura = usuarioComUep("prof.fr@ifpe.edu.br", UsuarioRole.PROFESSOR, "fruticultura");
        Usuario profSemUep = usuarioSemUep("prof.sem@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro olericultura = new Canteiro("c-01", "C01", "Olericultura", "olericultura");
        Canteiro fruticultura = new Canteiro("p-01", "P01", "Fruticultura", "fruticultura");
        CanteiroAuthorizationService service = novoServico();

        assertThatCode(() -> service.exigirAdministracao(olericultura, profOlericultura)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirAdministracao(olericultura, outroProfOlericultura)).doesNotThrowAnyException();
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
    void exigirModeloRespeitaIsolamentoPorUep() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario profOlericultura = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profFruticultura = usuarioComUep("prof.fr@ifpe.edu.br", UsuarioRole.PROFESSOR, "fruticultura");
        Usuario profSemUep = usuarioSemUep("prof.sem@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        ModeloCultivo modeloOlericultura = modelo("olericultura");
        ModeloCultivo modeloFruticultura = modelo("fruticultura");
        ModeloCultivo modeloSemUep = modelo(null);
        CanteiroAuthorizationService service = novoServico();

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
    void uepParaCriacaoIgnoraPayloadForjadoDoProfessorEBloqueiaAdminESemUep() {
        Usuario admin = usuarioSemUep("admin@ifpe.edu.br", UsuarioRole.ADMIN);
        Usuario profOlericultura = usuarioComUep("prof.ol@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario outroProf = usuarioComUep("prof.ol2@ifpe.edu.br", UsuarioRole.PROFESSOR, "olericultura");
        Usuario profSemUep = usuarioSemUep("prof.sem@ifpe.edu.br", UsuarioRole.PROFESSOR);
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.uepParaCriacao(profOlericultura, "fruticultura")).isEqualTo("olericultura");
        assertThat(service.uepParaCriacao(profOlericultura, null)).isEqualTo("olericultura");
        assertThat(service.uepParaCriacao(outroProf, "fruticultura")).isEqualTo("olericultura");

        assertThatThrownBy(() -> service.uepParaCriacao(admin, "olericultura"))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.uepParaCriacao(profSemUep, "olericultura"))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.uepParaCriacao(aluno, "olericultura"))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void uepsDoAlunoDerivaDosVinculosPersistidosEDaUepPersistida() {
        Usuario alunoVinculado = usuarioSemUep("aluno1@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Usuario alunoSemVinculo = usuarioSemUep("aluno2@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Usuario professor = usuario("professor@ifpe.edu.br", UsuarioRole.PROFESSOR);
        when(responsavelRepository.findUepsByUsuarioId(alunoVinculado.getId()))
                .thenReturn(List.of("olericultura"));
        when(responsavelRepository.findUepsByUsuarioId(alunoSemVinculo.getId()))
                .thenReturn(List.of());
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.uepsDoAluno(alunoVinculado)).containsExactly("olericultura");
        assertThat(service.uepsDoAluno(alunoSemVinculo)).isEmpty();
        assertThat(service.uepsDoAluno(professor)).isEmpty();
        assertThat(service.uepsDoAluno(null)).isEmpty();
    }

    @Test
    void alunoComVinculoEmUmCanteiroNaoAcessaFichaDeOutroUuidDaMesmaUep() {
        Usuario aluno = usuarioSemUep("aluno@discente.ifpe.edu.br", UsuarioRole.ALUNO);
        Canteiro vinculado = new Canteiro("c-01", "C01", "Vinculado", "olericultura");
        Canteiro naoVinculado = new Canteiro("c-02", "C02", "Outro", "olericultura");
        when(responsavelRepository.existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrue("c-01", aluno.getId()))
                .thenReturn(true);
        when(responsavelRepository.existsByCanteiroIdAndUsuarioIdAndCanteiroAtivoTrue("c-02", aluno.getId()))
                .thenReturn(false);
        CanteiroAuthorizationService service = novoServico();

        assertThat(service.podeLer(vinculado, aluno)).isTrue();
        assertThat(service.podeEditar(vinculado, aluno)).isTrue();
        assertThat(service.podeLer(naoVinculado, aluno)).isFalse();
        assertThat(service.podeEditar(naoVinculado, aluno)).isFalse();
        assertThatThrownBy(() -> service.exigirLeitura(naoVinculado, aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEdicao(naoVinculado, aluno))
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
