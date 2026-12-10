package com.gestao.uep.controllers;

import com.gestao.uep.services.CanteiroNotFoundException;
import com.gestao.uep.services.FruticulturaConflictException;
import com.gestao.uep.services.FruticulturaNotFoundException;
import org.springframework.dao.DataIntegrityViolationException;
import com.gestao.uep.services.RecursoNaoEncontradoException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.bind.MethodArgumentNotValidException;

import java.sql.SQLException;
import java.util.Locale;
import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {

    private static final String SQLSTATE_UNIQUE_VIOLATION = "23505";

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> dadosInvalidos(MethodArgumentNotValidException exception) {
        String detalhe = exception.getBindingResult().getFieldErrors().stream()
                .map(erro -> erro.getField() + ": " + erro.getDefaultMessage())
                .distinct()
                .limit(8)
                .collect(java.util.stream.Collectors.joining("; "));
        return ResponseEntity.badRequest().body(Map.of(
                "codigo", "DADOS_INVALIDOS",
                "erro", detalhe.isBlank() ? "Revise os dados enviados" : detalhe
        ));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> requisicaoMalformada() {
        return ResponseEntity.badRequest().body(Map.of(
                "codigo", "DADOS_INVALIDOS",
                "erro", "Payload invalido ou contem campos nao permitidos"
        ));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> acessoNegado(AccessDeniedException exception) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("erro", mensagemSegura(exception, "Acesso negado")));
    }

    @ExceptionHandler(CanteiroNotFoundException.class)
    public ResponseEntity<Map<String, String>> canteiroNaoEncontrado(CanteiroNotFoundException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("erro", mensagemSegura(exception, "Canteiro nao encontrado")));
    }

    @ExceptionHandler(FruticulturaNotFoundException.class)
    public ResponseEntity<Map<String, String>> fruticulturaNaoEncontrada(FruticulturaNotFoundException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of(
                        "codigo", "RECURSO_NAO_ENCONTRADO",
                        "erro", mensagemSegura(exception, "Recurso nao encontrado")
                ));
    }

    @ExceptionHandler(FruticulturaConflictException.class)
    public ResponseEntity<Map<String, String>> conflitoFruticultura(FruticulturaConflictException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of(
                        "codigo", exception.getCodigo(),
                        "erro", mensagemSegura(exception, "Conflito ao atualizar o recurso")
                ));
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<Map<String, String>> conflitoConcorrencia() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of(
                        "codigo", FruticulturaConflictException.CODIGO_CONFLITO_VERSAO,
                        "erro", "O recurso foi alterado por outra sessao; recarregue os dados antes de tentar novamente"
                ));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> violacaoIntegridade(DataIntegrityViolationException exception) {
        Throwable causa = exception.getMostSpecificCause();
        if (causa instanceof SQLException sqlException
                && SQLSTATE_UNIQUE_VIOLATION.equals(sqlException.getSQLState())) {
            String detalhe = sqlException.getMessage() == null
                    ? ""
                    : sqlException.getMessage().toLowerCase(Locale.ROOT);
            if (detalhe.contains("posicao")) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of(
                                "codigo", FruticulturaConflictException.CODIGO_POSICAO_OCUPADA,
                                "erro", "Ja existe uma planta cadastrada nesta posicao da quadra"
                        ));
            }
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of(
                            "codigo", FruticulturaConflictException.CODIGO_DUPLICADO,
                            "erro", "Ja existe um registro ativo com o identificador informado"
                    ));
        }
        return ResponseEntity.badRequest()
                .body(Map.of(
                        "codigo", "DADOS_INVALIDOS",
                        "erro", "Os dados informados violam uma restricao de integridade"
                ));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> argumentoInvalido(IllegalArgumentException exception) {
        return ResponseEntity.badRequest()
                .body(Map.of(
                        "codigo", "DADOS_INVALIDOS",
                        "erro", mensagemSegura(exception, "Parametro invalido")
                ));
    }

    private String mensagemSegura(Throwable exception, String padrao) {
        if (exception == null || exception.getMessage() == null || exception.getMessage().isBlank()) {
            return padrao;
        }
        return exception.getMessage();
    }

    @ExceptionHandler(RecursoNaoEncontradoException.class)
    public ResponseEntity<Map<String, String>> recursoNaoEncontrado(RecursoNaoEncontradoException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of(
                        "codigo", "RECURSO_NAO_ENCONTRADO",
                        "erro", mensagemSegura(exception, "Recurso nao encontrado")
                ));
    }
}
