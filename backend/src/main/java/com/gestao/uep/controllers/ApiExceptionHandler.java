package com.gestao.uep.controllers;

import com.gestao.uep.services.CanteiroNotFoundException;
import com.gestao.uep.services.FruticulturaConflictException;
import com.gestao.uep.services.FruticulturaNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> acessoNegado(AccessDeniedException exception) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("erro", exception.getMessage()));
    }

    @ExceptionHandler(CanteiroNotFoundException.class)
    public ResponseEntity<Map<String, String>> canteiroNaoEncontrado(CanteiroNotFoundException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("erro", exception.getMessage()));
    }

    @ExceptionHandler(FruticulturaNotFoundException.class)
    public ResponseEntity<Map<String, String>> fruticulturaNaoEncontrada(FruticulturaNotFoundException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("codigo", "RECURSO_NAO_ENCONTRADO", "erro", exception.getMessage()));
    }

    @ExceptionHandler({FruticulturaConflictException.class, ObjectOptimisticLockingFailureException.class})
    public ResponseEntity<Map<String, String>> conflitoFruticultura(RuntimeException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("codigo", "CONFLITO_VERSAO", "erro", exception.getMessage()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> argumentoInvalido(IllegalArgumentException exception) {
        return ResponseEntity.badRequest()
                .body(Map.of("erro", exception.getMessage()));
    }
}
