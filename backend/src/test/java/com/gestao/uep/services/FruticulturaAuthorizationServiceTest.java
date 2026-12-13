package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.turma.TurmaRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FruticulturaAuthorizationServiceTest {

    @Mock
    private QuadraPomarResponsavelRepository responsavelRepository;

    @Mock
    private CanteiroResponsavelRepository canteiroResponsavelRepository;

    @Mock
    private TurmaRepository turmaRepository;

    private AlunoUepVinculoService vinculoService;
    private FruticulturaAuthorizationService service;
    private QuadraPomar quadra;

    @BeforeEach
    void setUp() {
        vinculoService = new AlunoUepVinculoService(
                canteiroResponsavelRepository, responsavelRepository, turmaRepository);
        service = new FruticulturaAuthorizationService(responsavelRepository, vinculoService, turmaRepository);
        quadra = new QuadraPomar(
                "banana", "BA", "Banana", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO
        );
    }

    @Test
    void permiteProfessorDaFruticulturaEmLeituraEdicaoEEquipamentos() {
        Usuario professor = professorComUep("fruticultura");

        assertThat(service.podeLer(quadra, professor)).isTrue();
        assertThat(service.podeEditar(quadra, professor)).isTrue();
        assertThatCode(() -> service.exigirAcessoLeituraPomar(professor)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirAcessoQuadraPorId("banana", professor)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirAcessoEquipamentos(professor)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirEdicaoFruticultura(professor)).doesNotThrowAnyException();
    }

    @Test
    void bloqueiaProfessorDeOlericulturaEmTodosOsRecursosDeFruticultura() {
        Usuario professor = professorComUep("olericultura");

        assertThat(service.podeLer(quadra, professor)).isFalse();
        assertThat(service.podeEditar(quadra, professor)).isFalse();
        assertThatThrownBy(() -> service.exigirAcessoLeituraPomar(professor))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoQuadraPorId("banana", professor))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoEquipamentos(professor))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEdicaoFruticultura(professor))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void bloqueiaProfessorSemUepPersistida() {
        Usuario professor = new Usuario("Prof", "prof.sem@ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);

        assertThat(service.podeLer(quadra, professor)).isFalse();
        assertThat(service.podeEditar(quadra, professor)).isFalse();
        assertThatThrownBy(() -> service.exigirLeitura(quadra, professor))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoEquipamentos(professor))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void permiteAlunoSemUepNoCadastroSomenteQuandoPossuirVinculoPersistidoNaQuadra() {
        Usuario aluno = aluno("00000000-0000-0000-0000-000000000701");
        assertThat(aluno.getUep()).isNull();
        when(responsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(aluno.getId())).thenReturn(true);
        when(responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue("banana", aluno.getId()))
                .thenReturn(true);
        when(responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue("manga", aluno.getId()))
                .thenReturn(false);

        assertThat(service.podeLer(quadra, aluno)).isTrue();
        assertThat(service.podeEditar(quadra, aluno)).isFalse();
        assertThatCode(() -> service.exigirAcessoLeituraPomar(aluno)).doesNotThrowAnyException();
        assertThatCode(() -> service.exigirAcessoQuadraPorId("banana", aluno)).doesNotThrowAnyException();

        assertThatThrownBy(() -> service.exigirAcessoQuadraPorId("manga", aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEdicao(quadra, aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoEquipamentos(aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void bloqueiaAlunoSemVinculoMesmoSeTiverUepNoCadastro() {
        Usuario aluno = aluno("00000000-0000-0000-0000-000000000702");
        aluno.alterarUep("fruticultura");
        when(responsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(aluno.getId())).thenReturn(false);
        when(responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue("banana", aluno.getId()))
                .thenReturn(false);

        assertThat(service.podeLer(quadra, aluno)).isFalse();
        assertThatThrownBy(() -> service.exigirAcessoLeituraPomar(aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoQuadraPorId("banana", aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoEquipamentos(aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void permiteAlunoMatriculadoEmTurmaFruticulturaAcessarPomarMasBloqueiaQuadraNaoVinculada() {
        Usuario aluno = aluno("00000000-0000-0000-0000-000000000705");
        when(responsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(aluno.getId())).thenReturn(false);
        when(turmaRepository.existsByAlunos_IdAndUep(aluno.getId(), "fruticultura")).thenReturn(true);
        when(responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue("banana", aluno.getId()))
                .thenReturn(false);
        when(canteiroResponsavelRepository.findUepsByUsuarioId(aluno.getId())).thenReturn(List.of());
        when(turmaRepository.findUepsByAlunoId(aluno.getId())).thenReturn(List.of("fruticultura"));

        assertThatCode(() -> service.exigirAcessoLeituraPomar(aluno)).doesNotThrowAnyException();
        assertThat(vinculoService.uepsDoAluno(aluno.getId())).containsExactly("fruticultura");
        assertThatThrownBy(() -> service.exigirAcessoQuadraPorId("banana", aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirRegistroManejo("banana", aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoEquipamentos(aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void permiteAlunoVinculadoRegistrarManejoNaPropriaQuadraEBloqueiaOutrasQuadras() {
        Usuario aluno = aluno("00000000-0000-0000-0000-000000000706");
        when(responsavelRepository.existsByUsuarioIdAndQuadraAtivoTrue(aluno.getId())).thenReturn(true);
        when(responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue("banana", aluno.getId()))
                .thenReturn(true);
        when(responsavelRepository.existsByQuadraIdAndUsuarioIdAndQuadraAtivoTrue("manga", aluno.getId()))
                .thenReturn(false);

        assertThatCode(() -> service.exigirRegistroManejo("banana", aluno)).doesNotThrowAnyException();
        assertThatThrownBy(() -> service.exigirRegistroManejo("manga", aluno))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEdicaoFruticultura(aluno))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void bloqueiaVinculoCrossUepDeAlunoJaVinculadoEmOlericultura() {
        Usuario professor = professorComUep("fruticultura");
        Usuario admin = new Usuario("Admin", "admin@ifpe.edu.br", "hash", UsuarioRole.ADMIN);
        Usuario aluno = aluno("00000000-0000-0000-0000-000000000703");
        when(canteiroResponsavelRepository.existsByUsuarioIdAndUepNot(aluno.getId(), "fruticultura"))
                .thenReturn(true);

        assertThat(service.podeVincularAluno(aluno, professor)).isFalse();
        assertThat(service.podeVincularAluno(aluno, admin)).isFalse();
    }

    @Test
    void permiteVincularAlunoSemUepSemVinculoEmOutraUep() {
        Usuario professor = professorComUep("fruticultura");
        Usuario aluno = aluno("00000000-0000-0000-0000-000000000704");
        when(canteiroResponsavelRepository.existsByUsuarioIdAndUepNot(aluno.getId(), "fruticultura"))
                .thenReturn(false);

        assertThat(service.podeVincularAluno(aluno, professor)).isTrue();
    }

    @Test
    void bloqueiaUsuarioDesativadoEQuadraInativa() {
        Usuario professorDesativado = professorComUep("fruticultura");
        professorDesativado.desativar();

        assertThat(service.podeLer(quadra, professorDesativado)).isFalse();
        assertThat(service.podeEditar(quadra, professorDesativado)).isFalse();

        Usuario professorAtivo = professorComUep("fruticultura");
        quadra.remover(professorAtivo);
        assertThat(service.podeLer(quadra, professorAtivo)).isFalse();
        assertThat(service.podeEditar(quadra, professorAtivo)).isFalse();
    }

    @Test
    void adminNaoPossuiAcessoPedagogicoAFruticultura() {
        Usuario admin = new Usuario("Admin", "admin@ifpe.edu.br", "hash", UsuarioRole.ADMIN);

        assertThat(service.podeAcessarPomar(admin)).isFalse();
        assertThat(service.podeLer(quadra, admin)).isFalse();
        assertThat(service.podeEditar(quadra, admin)).isFalse();
        assertThatThrownBy(() -> service.exigirAcessoEquipamentos(admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirAcessoQuadraPorId("banana", admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.exigirEdicaoFruticultura(admin))
                .isInstanceOf(AccessDeniedException.class);
    }

    private Usuario professorComUep(String uep) {
        Usuario professor = new Usuario("Prof", "prof@" + uep + ".ifpe.edu.br", "hash", UsuarioRole.PROFESSOR);
        professor.alterarUep(uep);
        return professor;
    }

    private Usuario aluno(String uuid) {
        return new Usuario(
                UUID.fromString(uuid), "Aluno", "aluno@discente.ifpe.edu.br", "hash",
                null, UsuarioRole.ALUNO, true
        );
    }
}
