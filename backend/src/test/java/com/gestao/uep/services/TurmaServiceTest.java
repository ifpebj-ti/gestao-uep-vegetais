package com.gestao.uep.services;

import com.gestao.uep.domain.turma.Turma;
import com.gestao.uep.domain.turma.TurmaRepository;
import com.gestao.uep.domain.turma.dto.EntrarTurmaDTO;
import com.gestao.uep.domain.turma.dto.TurmaDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TurmaServiceTest {
    private final TurmaRepository turmaRepository = mock(TurmaRepository.class);
    private final UsuarioRepository usuarioRepository = mock(UsuarioRepository.class);
    private final TurmaService service = new TurmaService(turmaRepository, usuarioRepository);

    @Test
    void studentJoiningClassSynchronizesUepAndEnrollmentIsIdempotent() {
        Usuario aluno = usuario("60000000-0000-0000-0000-000000000001", UsuarioRole.ALUNO, "olericultura");
        Usuario professor = usuario("60000000-0000-0000-0000-000000000002", UsuarioRole.PROFESSOR, "fruticultura");
        Turma turma = new Turma();
        turma.setId(UUID.fromString("60000000-0000-0000-0000-000000000003"));
        turma.setCodigo("ABC12345");
        turma.setNome("Fruticultura 2026");
        turma.setProfessor(professor);
        turma.setUep("fruticultura");
        turma.setAnoSemestre("2026.2");

        when(usuarioRepository.findByIdForUpdate(aluno.getId())).thenReturn(aluno);
        when(turmaRepository.findByCodigoForUpdate("ABC12345")).thenReturn(Optional.of(turma));
        when(turmaRepository.save(any(Turma.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.entrar(aluno, new EntrarTurmaDTO("abc12345"));
        service.entrar(aluno, new EntrarTurmaDTO("ABC12345"));

        assertThat(aluno.getUep()).isEqualTo("fruticultura");
        assertThat(turma.getAlunos()).containsExactly(aluno);
        verify(usuarioRepository, org.mockito.Mockito.times(2)).save(aluno);
    }

    @Test
    void nonStudentCannotJoin() {
        Usuario professor = usuario("60000000-0000-0000-0000-000000000004", UsuarioRole.PROFESSOR, "fruticultura");
        assertThatThrownBy(() -> service.entrar(professor, new EntrarTurmaDTO("ABC12345")))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        verify(turmaRepository, never()).findByCodigoForUpdate(any());
    }

    @Test
    void studentWithActiveBindingInAnotherUepCannotJoinCrossUepClass() {
        AlunoUepVinculoService vinculoService = mock(AlunoUepVinculoService.class);
        TurmaService serviceComVinculo = new TurmaService(turmaRepository, usuarioRepository, vinculoService);
        Usuario aluno = usuario("60000000-0000-0000-0000-000000000011", UsuarioRole.ALUNO, "olericultura");
        Usuario professor = usuario("60000000-0000-0000-0000-000000000012", UsuarioRole.PROFESSOR, "fruticultura");
        Turma turmaFrut = turma("60000000-0000-0000-0000-000000000013", professor, "fruticultura");

        when(usuarioRepository.findByIdForUpdate(aluno.getId())).thenReturn(aluno);
        when(turmaRepository.findByCodigoForUpdate("TURMA123")).thenReturn(Optional.of(turmaFrut));
        when(vinculoService.possuiVinculoCompativelComUep(aluno.getId(), "fruticultura")).thenReturn(false);

        assertThatThrownBy(() -> serviceComVinculo.entrar(aluno, new EntrarTurmaDTO("TURMA123")))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThat(aluno.getUep()).isEqualTo("olericultura");
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void studentListsOnlyClassesTheyJoined() {
        Usuario aluno = usuario("60000000-0000-0000-0000-000000000005", UsuarioRole.ALUNO, "olericultura");
        Turma turma = turma("60000000-0000-0000-0000-000000000006", aluno, "olericultura");
        when(turmaRepository.findAllByAlunos_IdOrderByCriadaEmDesc(aluno.getId())).thenReturn(java.util.List.of(turma));

        assertThat(service.listar(aluno)).extracting(TurmaDTO::id).containsExactly(turma.getId());
        verify(turmaRepository).findAllByAlunos_IdOrderByCriadaEmDesc(aluno.getId());
        verify(turmaRepository, never()).findAllByOrderByCriadaEmDesc();
    }

    @Test
    void professorListsOnlyTheirOwnUepClasses() {
        Usuario professor = usuario("60000000-0000-0000-0000-000000000007", UsuarioRole.PROFESSOR, "fruticultura");
        Turma turma = turma("60000000-0000-0000-0000-000000000008", professor, "fruticultura");
        when(turmaRepository.findAllByProfessorIdAndUepOrderByCriadaEmDesc(professor.getId(), "fruticultura"))
                .thenReturn(java.util.List.of(turma));

        assertThat(service.listar(professor)).extracting(TurmaDTO::id).containsExactly(turma.getId());
        verify(turmaRepository).findAllByProfessorIdAndUepOrderByCriadaEmDesc(professor.getId(), "fruticultura");
        verify(turmaRepository, never()).findAllByOrderByCriadaEmDesc();
    }

    @Test
    void adminCanListAllClasses() {
        Usuario admin = new Usuario(UUID.fromString("60000000-0000-0000-0000-000000000009"),
                "Admin", "admin@example.com", "hash", null, UsuarioRole.ADMIN, true);
        Turma turma = turma("60000000-0000-0000-0000-000000000010", admin, "olericultura");
        when(turmaRepository.findAllByOrderByCriadaEmDesc()).thenReturn(java.util.List.of(turma));

        assertThat(service.listar(admin)).extracting(TurmaDTO::id).containsExactly(turma.getId());
        verify(turmaRepository).findAllByOrderByCriadaEmDesc();
    }

    private Turma turma(String id, Usuario professor, String uep) {
        Turma turma = new Turma();
        turma.setId(UUID.fromString(id));
        turma.setCodigo("TURMA123");
        turma.setNome("Turma de teste");
        turma.setProfessor(professor);
        turma.setUep(uep);
        turma.setAnoSemestre("2026.2");
        return turma;
    }

    private Usuario usuario(String id, UsuarioRole role, String uep) {
        Usuario usuario = new Usuario(UUID.fromString(id), "Teste", id + "@example.com", "hash", null, role, true);
        usuario.alterarUep(uep);
        return usuario;
    }
}
