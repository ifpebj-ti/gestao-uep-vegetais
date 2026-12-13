package com.gestao.uep.controllers;

import com.gestao.uep.domain.usuario.dto.AceitarConviteProfessorDTO;
import com.gestao.uep.services.ConviteProfessorService;
import com.gestao.uep.services.RateLimitService;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.time.Duration;

@RestController
@RequestMapping("/api/auth/convites-professor")
public class ConviteProfessorController {

    private final ConviteProfessorService conviteProfessorService;
    private final RateLimitService rateLimitService;

    public ConviteProfessorController(ConviteProfessorService conviteProfessorService, RateLimitService rateLimitService) {
        this.conviteProfessorService = conviteProfessorService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping("/aceitar")
    public ResponseEntity<Map<String, String>> aceitar(@RequestBody @Valid AceitarConviteProfessorDTO dados,
                                                       HttpServletRequest request) {
        rateLimitService.requireAllowed("auth-accept-invite", rateLimitService.clientIp(request), dados.token(),
                30, 5, Duration.ofMinutes(15));
        if (dados.senha().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "A senha deve ter no máximo 72 bytes UTF-8");
        }
        conviteProfessorService.aceitar(dados.token(), dados.senha());
        return ResponseEntity.ok(Map.of("message", "Senha definida e conta ativada com sucesso"));
    }
}
