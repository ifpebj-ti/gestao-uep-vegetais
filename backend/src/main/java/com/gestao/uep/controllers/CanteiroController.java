package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroDetalheDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.CriarCanteiroDTO;
import com.gestao.uep.domain.canteiro.dto.DevolverFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoCicloDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ReabrirFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisRespostaDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.services.CanteiroService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.DeleteMapping;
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

    @PostMapping
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.CREATED)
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
    public ResponseEntity<Void> desativar(
            @PathVariable String id,
            @RequestParam(value = "versao", required = false) Long versao,
            @AuthenticationPrincipal Usuario usuario
    ) {
        service.desativar(id, versao, usuario);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}")
    public CanteiroDetalheDTO buscar(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.buscarDetalhe(id, usuario);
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

    @GetMapping("/{id}/ciclos")
    public List<FichaCampoCicloDTO> listarCiclos(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.listarCiclos(id, usuario);
    }

    @PutMapping("/{id}/ficha")
    public FichaCampoDTO atualizarFicha(
            @PathVariable String id,
            @RequestBody @Valid AtualizarFichaCampoDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.atualizarFicha(id, dados, usuario);
    }

    @PostMapping("/{id}/ficha/entrega")
    public FichaCampoDTO entregarFicha(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.entregarFicha(id, usuario);
    }

    @PostMapping("/{id}/ficha/devolucao")
    public FichaCampoDTO devolverFicha(
            @PathVariable String id,
            @RequestBody @Valid DevolverFichaCampoDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.devolverFicha(id, dados, usuario);
    }

    @PostMapping("/{id}/ficha/aprovacao")
    public FichaCampoDTO aprovarFicha(
            @PathVariable String id,
            @RequestBody @Valid AprovarFichaCampoDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.aprovarFicha(id, dados, usuario);
    }

    @PostMapping("/{id}/ficha/reabertura")
    public FichaCampoDTO reabrirFicha(
            @PathVariable String id,
            @RequestBody @Valid ReabrirFichaCampoDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.reabrirFicha(id, dados, usuario);
    }

    @GetMapping("/{id}/responsaveis")
    public ResponsaveisRespostaDTO listarResponsaveis(
            @PathVariable String id,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return service.buscarResponsaveis(id, usuario);
    }

    @PutMapping("/{id}/responsaveis")
    public ResponseEntity<ResponsaveisRespostaDTO> substituirResponsaveis(
            @PathVariable String id,
            @RequestBody @Valid ResponsaveisDTO dados,
            @AuthenticationPrincipal Usuario usuario
    ) {
        return ResponseEntity.ok(service.substituirResponsaveisComResposta(id, dados, usuario));
    }
}
