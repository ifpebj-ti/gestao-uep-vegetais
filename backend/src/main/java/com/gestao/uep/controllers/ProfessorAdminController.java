package com.gestao.uep.controllers;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.dto.DadosProfessorDTO;
import com.gestao.uep.domain.usuario.dto.ProfessorAdminDTO;
import com.gestao.uep.services.ProfessorAdminService;
import com.gestao.uep.services.ProfessorAdminService.ResultadoAlteracao;
import com.gestao.uep.services.RateLimitService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;
import java.time.Duration;

@RestController
@RequestMapping("/api/admin/professores")
public class ProfessorAdminController {

    private final ProfessorAdminService professores;
    private final RateLimitService rateLimitService;

    public ProfessorAdminController(ProfessorAdminService professores) {
        this(professores, null);
    }

    @Autowired
    public ProfessorAdminController(ProfessorAdminService professores, RateLimitService rateLimitService) {
        this.professores = professores;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping
    public List<ProfessorAdminDTO> listar() {
        return professores.listar();
    }

    @PostMapping
    public ResponseEntity<RespostaAlteracao> criar(
            @AuthenticationPrincipal Usuario administrador, @RequestBody @Valid DadosProfessorDTO dados,
            HttpServletRequest request
    ) {
        limitarEnvioDeEmail(administrador, request, dados.email());
        return responderAlteracao(professores.criar(administrador, dados), HttpStatus.CREATED);
    }

    @PutMapping("/{id}")
    public ResponseEntity<RespostaAlteracao> atualizar(
            @AuthenticationPrincipal Usuario administrador, @PathVariable UUID id,
            @RequestBody @Valid DadosProfessorDTO dados, HttpServletRequest request
    ) {
        limitarEnvioDeEmail(administrador, request, dados.email());
        return responderAlteracao(professores.atualizar(administrador, id, dados), HttpStatus.OK);
    }

    @PatchMapping("/{id}/uep")
    public ProfessorAdminDTO alterarUep(
            @AuthenticationPrincipal Usuario administrador, @PathVariable UUID id,
            @RequestBody @Valid AlterarUepDTO dados
    ) {
        return professores.alterarUep(administrador, id, dados.uep());
    }

    @PostMapping("/{id}/reenviar-convite")
    public ResponseEntity<RespostaAlteracao> reenviarConvite(
            @AuthenticationPrincipal Usuario administrador, @PathVariable UUID id, HttpServletRequest request
    ) {
        limitarEnvioDeEmail(administrador, request, id.toString());
        return responderAlteracao(professores.reenviarConvite(administrador, id), HttpStatus.OK);
    }

    @PatchMapping("/{id}/status")
    public ProfessorAdminDTO alterarStatus(
            @AuthenticationPrincipal Usuario administrador, @PathVariable UUID id,
            @RequestBody @Valid AlterarStatusDTO dados
    ) {
        return professores.alterarStatus(administrador, id, dados.ativo());
    }

    private static ResponseEntity<RespostaAlteracao> responderAlteracao(ResultadoAlteracao resultado, HttpStatus sucesso) {
        ProfessorAdminDTO professor = resultado.professor();
        if (resultado.envio() == null) {
            return ResponseEntity.status(sucesso).body(new RespostaAlteracao(professor, null, null));
        }
        if (resultado.envio().foiEnviado()) {
            return ResponseEntity.status(sucesso).body(new RespostaAlteracao(professor, true, null));
        }

        String mensagem = professor.convitePendente()
                ? "Os dados foram salvos, mas o convite não pôde ser enviado. Use Reenviar convite."
                : "Os dados foram salvos, mas o e-mail de confirmação não pôde ser enviado. Solicite o reenvio para o novo endereço.";
        return ResponseEntity.accepted().body(new RespostaAlteracao(professor, false, mensagem));
    }

    private void limitarEnvioDeEmail(Usuario administrador, HttpServletRequest request, String destino) {
        if (rateLimitService == null) {
            return;
        }
        rateLimitService.requireAllowed("admin-email", rateLimitService.clientIp(request), destino,
                60, 10, Duration.ofHours(1));
        if (administrador != null && administrador.getId() != null) {
            rateLimitService.requireAllowed("admin-email-admin", administrador.getId().toString(),
                    50, Duration.ofHours(1));
        }
    }

    public record AlterarUepDTO(@NotBlank(message = "Informe a UEP do professor") String uep) {
    }

    public record AlterarStatusDTO(@NotNull(message = "Informe se o professor deve ficar ativo") Boolean ativo) {
    }

    public record RespostaAlteracao(ProfessorAdminDTO professor, Boolean emailEnviado, String message) {
    }
}
