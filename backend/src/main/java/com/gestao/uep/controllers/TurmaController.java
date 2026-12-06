package com.gestao.uep.controllers;

import com.gestao.uep.domain.turma.dto.CriarTurmaDTO;
import com.gestao.uep.domain.turma.dto.EntrarTurmaDTO;
import com.gestao.uep.domain.turma.dto.TurmaDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.services.TurmaService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/turmas")
public class TurmaController {
    private final TurmaService service;

    public TurmaController(TurmaService service) { this.service = service; }

    @PostMapping
    public TurmaDTO criar(@RequestBody @Valid CriarTurmaDTO dados,
                          @AuthenticationPrincipal Usuario usuario) {
        return service.criar(usuario, dados);
    }

    @GetMapping
    public List<TurmaDTO> listar(@AuthenticationPrincipal Usuario usuario) { return service.listar(usuario); }

    @PostMapping("/entrar")
    public TurmaDTO entrar(@RequestBody @Valid EntrarTurmaDTO dados,
                           @AuthenticationPrincipal Usuario usuario) {
        return service.entrar(usuario, dados);
    }
}
