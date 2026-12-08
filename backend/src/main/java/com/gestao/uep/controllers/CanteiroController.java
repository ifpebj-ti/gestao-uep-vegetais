package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroDetalheDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.CriarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.services.CanteiroService;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/canteiros")
public class CanteiroController {

    private final CanteiroService service;

    public CanteiroController(CanteiroService service) {
        this.service = service;
    }

    @GetMapping
    public List<CanteiroResumoDTO> listar(@AuthenticationPrincipal Usuario usuario) {
        return service.listar(usuario);
    }

    @GetMapping("/{id}")
    public CanteiroDetalheDTO buscar(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.buscarDetalhe(id, usuario);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CanteiroResumoDTO criar(
            @RequestBody @Valid CriarCanteiroDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.criar(dados, usuario);
    }

    @PutMapping("/{id}")
    public CanteiroResumoDTO atualizar(
            @PathVariable String id,
            @RequestBody @Valid AtualizarCanteiroDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizar(id, dados, usuario);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desativar(
            @PathVariable String id,
            @RequestParam(required = false) Long versao,
            @AuthenticationPrincipal Usuario usuario
    ) {
        service.desativar(id, versao, usuario);
    }

    @GetMapping("/{id}/ficha")
    public FichaCampoDTO buscarFicha(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.buscarFicha(id, usuario);
    }

    @GetMapping("/{id}/historico")
    public List<HistoricoFichaCampoDTO> buscarHistoricoFicha(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.buscarHistorico(id, usuario);
    }

    @PutMapping("/{id}/ficha")
    public FichaCampoDTO atualizarFicha(
            @PathVariable String id,
            @RequestBody @Valid AtualizarFichaCampoDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizarFicha(id, dados, usuario);
    }

    @GetMapping("/{id}/responsaveis")
    public List<AlunoResumoDTO> listarResponsaveis(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.listarResponsaveis(id, usuario);
    }

    @PutMapping("/{id}/responsaveis")
    public List<AlunoResumoDTO> substituirResponsaveis(
            @PathVariable String id,
            @RequestBody ResponsaveisDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.substituirResponsaveis(id, dados, usuario).stream()
                .map(AlunoResumoDTO::from)
                .toList();
    }
}
