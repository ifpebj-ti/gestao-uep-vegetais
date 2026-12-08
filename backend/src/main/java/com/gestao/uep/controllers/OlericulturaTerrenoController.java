package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.services.CanteiroService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/olericultura/terreno")
public class OlericulturaTerrenoController {

    private final CanteiroService service;

    public OlericulturaTerrenoController(CanteiroService service) {
        this.service = service;
    }

    @GetMapping
    public TerrenoUepDTO buscar(@AuthenticationPrincipal Usuario usuario) {
        return service.buscarTerrenoOlericultura(usuario);
    }

    @PutMapping
    public TerrenoUepDTO atualizar(
            @RequestBody @Valid AtualizarTerrenoUepDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizarTerrenoOlericultura(dados, usuario);
    }
}
