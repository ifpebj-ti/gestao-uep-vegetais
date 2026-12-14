package com.gestao.uep.services;

import com.gestao.uep.controllers.TarefaAlunoController;
import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.tarefa.TarefaAluno;
import com.gestao.uep.domain.tarefa.TarefaAlunoRepository;
import com.gestao.uep.domain.tarefa.dto.AtualizarStatusTarefaDTO;
import com.gestao.uep.domain.tarefa.dto.CriarTarefaAlunoDTO;
import com.gestao.uep.domain.tarefa.dto.TarefaAlunoDTO;
import com.gestao.uep.domain.turma.Turma;
import com.gestao.uep.domain.turma.TurmaRepository;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TarefaAlunoServiceTest {

    @Mock
    private TarefaAlunoRepository tarefaRepository;
    @Mock
    private CanteiroRepository canteiroRepository;
    @Mock
    private TurmaRepository turmaRepository;

    private TarefaAlunoService service;
    private TarefaAlunoController controller;
    private Usuario alunoOleri;
    private Usuario outroAlunoOleri;
    private Usuario alunoFruti;
    private Usuario professorOleri;
    private Usuario admin;
    private Canteiro canteiroOleri;
    private Turma turmaOleri;

    @BeforeEach
    void setUp() {
        service = new TarefaAlunoService(tarefaRepository, canteiroRepository, turmaRepository);
        controller = new TarefaAlunoController(service);

        alunoOleri = new Usuario(UUID.randomUUID(), "Aluno Oleri", "aluno@discente.ifpe.edu.br", "hash", null, UsuarioRole.ALUNO, true);
        alunoOleri.alterarUep(Uep.OLERICULTURA);

        outroAlunoOleri = new Usuario(UUID.randomUUID(), "Outro Aluno", "outro@discente.ifpe.edu.br", "hash", null, UsuarioRole.ALUNO, true);
        outroAlunoOleri.alterarUep(Uep.OLERICULTURA);

        alunoFruti = new Usuario(UUID.randomUUID(), "Aluno Fruti", "fruti@discente.ifpe.edu.br", "hash", null, UsuarioRole.ALUNO, true);
        alunoFruti.alterarUep(Uep.FRUTICULTURA);

        professorOleri = new Usuario(UUID.randomUUID(), "Prof Oleri", "prof@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
        professorOleri.alterarUep(Uep.OLERICULTURA);

        admin = new Usuario(UUID.randomUUID(), "Admin", "admin@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.ADMIN, true);

        canteiroOleri = new Canteiro("c-01", "C01", "Canteiro 01", Uep.OLERICULTURA);
        turmaOleri = new Turma();
        turmaOleri.setId(UUID.randomUUID());
        turmaOleri.setUep(Uep.OLERICULTURA);
    }

    private TarefaAluno tarefaExemplo(Usuario dono) {
        TarefaAluno t = new TarefaAluno(canteiroOleri, turmaOleri, dono, "Irrigar C01", "Usar regador", "irrigacao", "2026-12-20");
        ReflectionTestUtils.setField(t, "id", UUID.randomUUID());
        ReflectionTestUtils.invokeMethod(t, "aoCriar");
        return t;
    }

    @Test
    void deveListarTarefasPorPapelEUep() {
        TarefaAluno t = tarefaExemplo(alunoOleri);
        when(tarefaRepository.findAllByAlunoId(alunoOleri.getId())).thenReturn(List.of(t));
        when(tarefaRepository.findAllByAlunoIdAndCanteiroId(alunoOleri.getId(), "c-01")).thenReturn(List.of(t));
        when(tarefaRepository.findAllByCanteiroId("c-01")).thenReturn(List.of(t));
        when(tarefaRepository.findAllByCanteiroUep(Uep.OLERICULTURA)).thenReturn(List.of(t));

        assertEquals(1, controller.listar(alunoOleri, null).size());
        assertEquals(1, controller.listar(alunoOleri, "  c-01 ").size());
        assertEquals(1, controller.listar(professorOleri, null).size());
        assertEquals(1, controller.listar(professorOleri, "c-01").size());
        assertEquals(1, controller.listar(admin, null).size());
        assertEquals(1, controller.listar(admin, "c-01").size());

        assertThrows(AccessDeniedException.class, () -> service.listar(null, null));
        assertThrows(AccessDeniedException.class, () -> service.listar(alunoFruti, null));
    }

    @Test
    void deveCriarTarefaParaAlunoDeOlericulturaEValidarRestricoes() {
        when(canteiroRepository.findById("c-01")).thenReturn(Optional.of(canteiroOleri));
        when(turmaRepository.findAllByAlunos_IdOrderByCriadaEmDesc(alunoOleri.getId())).thenReturn(List.of(turmaOleri));
        when(tarefaRepository.save(any(TarefaAluno.class))).thenAnswer(inv -> {
            TarefaAluno saved = inv.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", UUID.randomUUID());
            ReflectionTestUtils.invokeMethod(saved, "aoCriar");
            return saved;
        });

        TarefaAlunoDTO dto = controller.criar(
                new CriarTarefaAlunoDTO("c-01", "Capina manual", "  Entre linhas  ", "TRATOS", "2026-12-25"),
                alunoOleri
        );

        assertEquals("c-01", dto.canteiroId());
        assertEquals("Capina manual", dto.titulo());
        assertEquals("Entre linhas", dto.descricao());
        assertEquals("tratos", dto.tipo());
        assertEquals(turmaOleri.getId(), dto.turmaId());
        assertFalse(dto.concluida());
        assertFalse(dto.vistoProfessor());
        assertNotNull(dto.criadaEm());

        assertThrows(AccessDeniedException.class, () ->
                service.criar(professorOleri, new CriarTarefaAlunoDTO("c-01", "T", null, "tratos", null)));
        assertThrows(AccessDeniedException.class, () ->
                service.criar(alunoFruti, new CriarTarefaAlunoDTO("c-01", "T", null, "tratos", null)));
        assertThrows(IllegalArgumentException.class, () ->
                service.criar(alunoOleri, new CriarTarefaAlunoDTO("c-01", "T", null, "tipo-invalido", null)));

        when(canteiroRepository.findById("c-inexistente")).thenReturn(Optional.empty());
        assertThrows(RecursoNaoEncontradoException.class, () ->
                service.criar(alunoOleri, new CriarTarefaAlunoDTO("c-inexistente", "T", null, "tratos", null)));
    }

    @Test
    void deveAlterarStatusConcederVistoERemoverTarefaComAutorizacao() {
        TarefaAluno t = tarefaExemplo(alunoOleri);
        when(tarefaRepository.findById(t.getId())).thenReturn(Optional.of(t));
        when(tarefaRepository.save(any(TarefaAluno.class))).thenAnswer(inv -> inv.getArgument(0));

        TarefaAlunoDTO concluida = controller.alterarStatus(t.getId(), new AtualizarStatusTarefaDTO(true), alunoOleri);
        assertTrue(concluida.concluida());
        assertNotNull(concluida.concluidaEm());

        TarefaAlunoDTO reaberta = controller.alterarStatus(t.getId(), new AtualizarStatusTarefaDTO(false), alunoOleri);
        assertFalse(reaberta.concluida());
        assertNull(reaberta.concluidaEm());

        assertThrows(AccessDeniedException.class, () -> service.alterarStatus(outroAlunoOleri, t.getId(), true));
        assertThrows(AccessDeniedException.class, () -> service.alterarStatus(professorOleri, t.getId(), true));

        TarefaAlunoDTO comVisto = controller.darVisto(t.getId(), professorOleri);
        assertTrue(comVisto.vistoProfessor());
        assertEquals("Prof Oleri", comVisto.vistoPor());

        assertThrows(AccessDeniedException.class, () -> service.darVisto(alunoOleri, t.getId()));
        assertThrows(AccessDeniedException.class, () -> service.remover(outroAlunoOleri, t.getId()));
        assertThrows(AccessDeniedException.class, () -> service.remover(professorOleri, t.getId()));

        controller.remover(t.getId(), alunoOleri);
        verify(tarefaRepository).delete(t);

        UUID idInexistente = UUID.randomUUID();
        when(tarefaRepository.findById(idInexistente)).thenReturn(Optional.empty());
        assertThrows(RecursoNaoEncontradoException.class, () -> service.alterarStatus(alunoOleri, idInexistente, true));
        assertThrows(RecursoNaoEncontradoException.class, () -> service.darVisto(professorOleri, idInexistente));
        assertThrows(RecursoNaoEncontradoException.class, () -> service.remover(alunoOleri, idInexistente));
    }
}
