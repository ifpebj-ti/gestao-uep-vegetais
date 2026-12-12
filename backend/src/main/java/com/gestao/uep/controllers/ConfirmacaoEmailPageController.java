package com.gestao.uep.controllers;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

@RestController
public class ConfirmacaoEmailPageController {

    private static final String CONTENT_SECURITY_POLICY =
            "default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'none'; "
                    + "base-uri 'none'; frame-ancestors 'none'";

    @GetMapping(value = "/api/auth/confirmacao", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<Resource> pagina() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("Content-Security-Policy", CONTENT_SECURITY_POLICY)
                .header("Referrer-Policy", "no-referrer")
                .contentType(MediaType.TEXT_HTML)
                .body(new ClassPathResource("confirmacao-email.html"));
    }

    @GetMapping(value = "/api/auth/confirmacao-script", produces = "application/javascript")
    public ResponseEntity<Resource> script() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ZERO).cachePrivate().mustRevalidate())
                .contentType(MediaType.parseMediaType("application/javascript;charset=UTF-8"))
                .body(new ClassPathResource("confirmacao-email-script.js"));
    }
}
