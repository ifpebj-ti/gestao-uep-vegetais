package com.gestao.uep.controllers;

import com.gestao.uep.services.CanteiroConflictException;
import com.gestao.uep.services.CanteiroNotFoundException;
import com.gestao.uep.services.FruticulturaConflictException;
import com.gestao.uep.services.FruticulturaNotFoundException;
import com.gestao.uep.services.RecursoNaoEncontradoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.sql.SQLException;
import java.util.Locale;
import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {

    private static final String SQLSTATE_UNIQUE_VIOLATION = "23505";

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> acessoNegado(AccessDeniedException exception) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("erro", mensagemSegura(exception, "Acesso negado")));
    }

    @ExceptionHandler(CanteiroNotFoundException.class)
    public ResponseEntity<Map<String, String>> canteiroNaoEncontrado(CanteiroNotFoundException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of(
                        "codigo", "RECURSO_NAO_ENCONTRADO",
                        "erro", mensagemSegura(exception, "Canteiro nao encontrado")
                ));
    }

    @ExceptionHandler(CanteiroConflictException.class)
    public ResponseEntity<Map<String, String>> conflitoCanteiro(CanteiroConflictException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of(
                        "codigo", exception.getCodigo(),
                        "erro", mensagemSegura(exception, "Conflito ao atualizar o canteiro")
                ));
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
                        "codigo", CanteiroConflictException.CODIGO_CONFLITO_VERSAO,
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
                            "codigo", CanteiroConflictException.CODIGO_DUPLICADO,
                            "erro", "Ja existe um registro ativo com o identificador informado"
                    ));
        }
        return ResponseEntity.badRequest()
                .body(Map.of(
                        "codigo", "DADOS_INVALIDOS",
                        "erro", "Os dados informados violam uma restricao de integridade"
                ));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> validacaoFalhou(MethodArgumentNotValidException exception) {
        String mensagem = exception.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .filter(msg -> msg != null && !msg.isBlank())
                .findFirst()
                .orElse("Dados de entrada invalidos");
        return ResponseEntity.badRequest()
                .body(Map.of(
                        "codigo", "DADOS_INVALIDOS",
                        "erro", mensagem
                ));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<Map<String, String>> parametroAusente(MissingServletRequestParameterException exception) {
        return ResponseEntity.badRequest()
                .body(Map.of(
                        "codigo", "DADOS_INVALIDOS",
                        "erro", "Parametro obrigatorio ausente: " + exception.getParameterName()
                ));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> corpoIlegivel() {
        return ResponseEntity.badRequest()
                .body(Map.of(
                        "codigo", "DADOS_INVALIDOS",
                        "erro", "Payload JSON invalido ou valor fora do contrato esperado"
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

    @ExceptionHandler(RecursoNaoEncontradoException.class)
    public ResponseEntity<Map<String, String>> recursoNaoEncontrado(RecursoNaoEncontradoException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of(
                        "codigo", "RECURSO_NAO_ENCONTRADO",
                        "erro", mensagemSegura(exception, "Recurso nao encontrado")
                ));
    }

    private String mensagemSegura(Throwable exception, String padrao) {
        if (exception == null || exception.getMessage() == null || exception.getMessage().isBlank()) {
            return padrao;
        }
        return exception.getMessage();
    }
}
