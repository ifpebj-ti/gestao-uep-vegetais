package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.tarefa.TarefaAluno;
import com.gestao.uep.domain.tarefa.TarefaAlunoRepository;
import com.gestao.uep.domain.tarefa.dto.CriarTarefaAlunoDTO;
import com.gestao.uep.domain.tarefa.dto.TarefaAlunoDTO;
import com.gestao.uep.domain.turma.Turma;
import com.gestao.uep.domain.turma.TurmaRepository;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class TarefaAlunoService {

    private static final Set<String> TIPOS_VALIDOS = Set.of(
            "preparo", "semeadura", "irrigacao", "tratos", "adubacao", "colheita", "outro"
    );

    private final TarefaAlunoRepository tarefaRepository;
    private final CanteiroRepository canteiroRepository;
    private final TurmaRepository turmaRepository;

    public TarefaAlunoService(
            TarefaAlunoRepository tarefaRepository,
            CanteiroRepository canteiroRepository,
            TurmaRepository turmaRepository
    ) {
        this.tarefaRepository = tarefaRepository;
        this.canteiroRepository = canteiroRepository;
        this.turmaRepository = turmaRepository;
    }

    @Transactional(readOnly = true)
    public List<TarefaAlunoDTO> listar(Usuario usuario, String canteiroId) {
        if (usuario == null) {
            throw new AccessDeniedException("Usuário não autenticado");
        }

        String canteiroFiltrado = normalizarOpcional(canteiroId);
        List<TarefaAluno> tarefas;

        if (usuario.getRole() == UsuarioRole.ALUNO) {
            exigirUepOlericultura(usuario);
            tarefas = canteiroFiltrado != null
                    ? tarefaRepository.findAllByAlunoIdAndCanteiroId(usuario.getId(), canteiroFiltrado)
                    : tarefaRepository.findAllByAlunoId(usuario.getId());
        } else if (usuario.getRole() == UsuarioRole.PROFESSOR) {
            exigirUepOlericultura(usuario);
            tarefas = canteiroFiltrado != null
                    ? tarefaRepository.findAllByCanteiroId(canteiroFiltrado)
                    : tarefaRepository.findAllByCanteiroUep(Uep.OLERICULTURA);
        } else if (usuario.getRole() == UsuarioRole.ADMIN) {
            tarefas = canteiroFiltrado != null
                    ? tarefaRepository.findAllByCanteiroId(canteiroFiltrado)
                    : tarefaRepository.findAllByCanteiroUep(Uep.OLERICULTURA);
        } else {
            throw new AccessDeniedException("Acesso negado às tarefas");
        }

        return tarefas.stream().map(TarefaAlunoDTO::from).toList();
    }

    @Transactional
    public TarefaAlunoDTO criar(Usuario usuario, CriarTarefaAlunoDTO dados) {
        if (usuario == null || usuario.getRole() != UsuarioRole.ALUNO) {
            throw new AccessDeniedException("Somente alunos podem criar tarefas práticas");
        }
        exigirUepOlericultura(usuario);

        String tipoNormalizado = dados.tipo().trim().toLowerCase(Locale.ROOT);
        if (!TIPOS_VALIDOS.contains(tipoNormalizado)) {
            throw new IllegalArgumentException("Tipo de tarefa inválido");
        }

        String canteiroId = dados.canteiroId().trim();
        Canteiro canteiro = canteiroRepository.findById(canteiroId)
                .filter(Canteiro::isAtivo)
                .filter(c -> Uep.OLERICULTURA.equals(c.getUep()))
                .orElseThrow(() -> new RecursoNaoEncontradoException("Canteiro"));

        Turma turma = turmaRepository.findAllByAlunos_IdOrderByCriadaEmDesc(usuario.getId()).stream()
                .filter(t -> Uep.OLERICULTURA.equals(t.getUep()))
                .findFirst()
                .orElse(null);

        TarefaAluno tarefa = new TarefaAluno(
                canteiro,
                turma,
                usuario,
                dados.titulo().trim(),
                normalizarOpcional(dados.descricao()),
                tipoNormalizado,
                normalizarOpcional(dados.dataLimite())
        );

        return TarefaAlunoDTO.from(tarefaRepository.save(tarefa));
    }

    @Transactional
    public TarefaAlunoDTO alterarStatus(Usuario usuario, UUID tarefaId, boolean concluida) {
        if (usuario == null || usuario.getRole() != UsuarioRole.ALUNO) {
            throw new AccessDeniedException("Somente o aluno responsável pode alterar o status da tarefa");
        }
        exigirUepOlericultura(usuario);

        TarefaAluno tarefa = tarefaRepository.findById(tarefaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Tarefa"));

        if (!tarefa.getAluno().getId().equals(usuario.getId())) {
            throw new AccessDeniedException("Você só pode alterar suas próprias tarefas");
        }

        tarefa.alterarConclusao(concluida);
        return TarefaAlunoDTO.from(tarefaRepository.save(tarefa));
    }

    @Transactional
    public TarefaAlunoDTO darVisto(Usuario usuario, UUID tarefaId) {
        if (usuario == null || usuario.getRole() != UsuarioRole.PROFESSOR) {
            throw new AccessDeniedException("Somente professores podem conceder visto docente");
        }
        exigirUepOlericultura(usuario);

        TarefaAluno tarefa = tarefaRepository.findById(tarefaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Tarefa"));

        if (!Uep.OLERICULTURA.equals(tarefa.getCanteiro().getUep())) {
            throw new AccessDeniedException("Tarefa pertence a outra UEP");
        }

        tarefa.concederVisto(usuario);
        return TarefaAlunoDTO.from(tarefaRepository.save(tarefa));
    }

    @Transactional
    public void remover(Usuario usuario, UUID tarefaId) {
        if (usuario == null || usuario.getRole() != UsuarioRole.ALUNO) {
            throw new AccessDeniedException("Somente o aluno responsável pode remover a tarefa");
        }
        exigirUepOlericultura(usuario);

        TarefaAluno tarefa = tarefaRepository.findById(tarefaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Tarefa"));

        if (!tarefa.getAluno().getId().equals(usuario.getId())) {
            throw new AccessDeniedException("Você só pode remover suas próprias tarefas");
        }

        tarefaRepository.delete(tarefa);
    }

    private void exigirUepOlericultura(Usuario usuario) {
        if (!Uep.OLERICULTURA.equals(usuario.getUep())) {
            throw new AccessDeniedException("Acesso restrito à UEP Olericultura");
        }
    }

    private String normalizarOpcional(String valor) {
        if (valor == null) return null;
        String trimmed = valor.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
