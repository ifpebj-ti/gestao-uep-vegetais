package com.gestao.uep.controllers;

import com.gestao.uep.domain.tarefa.dto.AtualizarStatusTarefaDTO;
import com.gestao.uep.domain.tarefa.dto.CriarTarefaAlunoDTO;
import com.gestao.uep.domain.tarefa.dto.TarefaAlunoDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.services.TarefaAlunoService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/tarefas")
public class TarefaAlunoController {

    private final TarefaAlunoService service;

    public TarefaAlunoController(TarefaAlunoService service) {
        this.service = service;
    }

    @GetMapping
    public List<TarefaAlunoDTO> listar(
            @AuthenticationPrincipal Usuario usuario,
            @RequestParam(required = false) String canteiroId
    ) {
        return service.listar(usuario, canteiroId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TarefaAlunoDTO criar(
            @RequestBody @Valid CriarTarefaAlunoDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.criar(usuario, dados);
    }

    @PutMapping("/{id}/status")
    public TarefaAlunoDTO alterarStatus(
            @PathVariable UUID id,
            @RequestBody @Valid AtualizarStatusTarefaDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.alterarStatus(usuario, id, dados.concluida());
    }

    @PutMapping("/{id}/visto")
    public TarefaAlunoDTO darVisto(
            @PathVariable UUID id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.darVisto(usuario, id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remover(
            @PathVariable UUID id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        service.remover(usuario, id);
    }
}
