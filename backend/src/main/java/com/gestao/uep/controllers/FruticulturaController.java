package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.services.FruticulturaService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/fruticultura")
public class FruticulturaController {

    private final FruticulturaService service;

    public FruticulturaController(FruticulturaService service) {
        this.service = service;
    }

    @GetMapping("/terreno")
    public TerrenoUepDTO buscarTerreno(@AuthenticationPrincipal Usuario usuario) {
        return service.buscarTerreno(usuario);
    }

    @PutMapping("/terreno")
    public TerrenoUepDTO atualizarTerreno(
            @RequestBody @Valid AtualizarTerrenoUepDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizarTerreno(dados, usuario);
    }

    @GetMapping("/quadras")
    public List<QuadraPomarDTO> listarQuadras(@AuthenticationPrincipal Usuario usuario) {
        return service.listarQuadras(usuario);
    }

    @GetMapping("/quadras/{id}")
    public QuadraPomarDTO buscarQuadra(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.buscarQuadra(id, usuario);
    }

    @PostMapping("/quadras")
    @ResponseStatus(HttpStatus.CREATED)
    public QuadraPomarDTO criarQuadra(
            @RequestBody @Valid QuadraPomarInputDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.criarQuadra(dados, usuario);
    }

    @PutMapping("/quadras/{id}")
    public QuadraPomarDTO atualizarQuadra(
            @PathVariable String id,
            @RequestBody @Valid QuadraPomarInputDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizarQuadra(id, dados, usuario);
    }

    @DeleteMapping("/quadras/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removerQuadra(@PathVariable String id, @AuthenticationPrincipal Usuario usuario) {
        service.removerQuadra(id, usuario);
    }

    @PutMapping("/quadras/{id}/responsaveis")
    public List<AlunoResumoDTO> substituirResponsaveis(
            @PathVariable String id,
            @RequestBody @Valid QuadraPomarResponsaveisDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.substituirResponsaveis(id, dados, usuario);
    }

    @GetMapping("/quadras/{quadraId}/plantas")
    public List<PlantaPomarDTO> listarPlantas(
            @PathVariable String quadraId,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.listarPlantas(quadraId, usuario);
    }

    @PostMapping("/quadras/{quadraId}/plantas")
    @ResponseStatus(HttpStatus.CREATED)
    public PlantaPomarDTO criarPlanta(
            @PathVariable String quadraId,
            @RequestBody @Valid PlantaPomarInputDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.criarPlanta(quadraId, dados, usuario);
    }

    @PutMapping("/plantas/{id}")
    public PlantaPomarDTO atualizarPlanta(
            @PathVariable UUID id,
            @RequestBody @Valid PlantaPomarInputDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizarPlanta(id, dados, usuario);
    }

    @GetMapping("/quadras/{quadraId}/manejos")
    public List<ManejoPomarDTO> listarManejos(
            @PathVariable String quadraId,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.listarManejos(quadraId, usuario);
    }

    @PostMapping("/quadras/{quadraId}/manejos")
    @ResponseStatus(HttpStatus.CREATED)
    public ManejoPomarDTO criarManejo(
            @PathVariable String quadraId,
            @RequestBody @Valid ManejoPomarInputDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.criarManejo(quadraId, dados, usuario);
    }

    @DeleteMapping("/manejos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removerManejo(
            @PathVariable UUID id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        service.removerManejo(id, usuario);
    }

    @GetMapping("/equipamentos")
    public List<EquipamentoPomarDTO> listarEquipamentos(@AuthenticationPrincipal Usuario usuario) {
        return service.listarEquipamentos(usuario);
    }

    @PostMapping("/equipamentos")
    @ResponseStatus(HttpStatus.CREATED)
    public EquipamentoPomarDTO criarEquipamento(
            @RequestBody @Valid EquipamentoPomarInputDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.criarEquipamento(dados, usuario);
    }

    @PutMapping("/equipamentos/{id}")
    public EquipamentoPomarDTO atualizarEquipamento(
            @PathVariable UUID id,
            @RequestBody @Valid EquipamentoPomarInputDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizarEquipamento(id, dados, usuario);
    }

    @DeleteMapping("/equipamentos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removerEquipamento(
            @PathVariable UUID id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        service.removerEquipamento(id, usuario);
    }
}
