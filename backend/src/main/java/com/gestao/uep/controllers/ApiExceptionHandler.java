package com.gestao.uep.controllers;

import com.gestao.uep.services.CanteiroNotFoundException;
import com.gestao.uep.services.CanteiroConflictException;
import com.gestao.uep.services.FruticulturaConflictException;
import com.gestao.uep.services.FruticulturaNotFoundException;
import com.gestao.uep.services.RecursoNaoEncontradoException;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.sql.SQLException;
import java.util.regex.Pattern;

import static com.gestao.uep.services.FruticulturaConflictException.CODIGO_CONFLITO_VERSAO;
import static com.gestao.uep.services.FruticulturaConflictException.CODIGO_DUPLICADO;
import static com.gestao.uep.services.FruticulturaConflictException.CODIGO_POSICAO_OCUPADA;
import static org.springframework.http.HttpHeaders.EMPTY;

@RestControllerAdvice
@Order(Ordered.LOWEST_PRECEDENCE)
public class ApiExceptionHandler {

    private static final String SQLSTATE_UNIQUE_VIOLATION = "23505";
    private static final Pattern NOME_RESTRICAO_UNICA =
            Pattern.compile("unique constraint (?:\"([^\"]+)\"|([^\\s\"]+))", Pattern.CASE_INSENSITIVE);

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> dadosInvalidos() {
        return erroPadrao(HttpStatus.BAD_REQUEST, EMPTY);
    }

    @ExceptionHandler({IllegalArgumentException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class})
    public ResponseEntity<ApiErrorResponse> argumentoInvalido() {
        return erroPadrao(HttpStatus.BAD_REQUEST, EMPTY);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> requisicaoMalformada() {
        return resposta(HttpStatus.BAD_REQUEST, "DADOS_INVALIDOS", "A requisição contém campos ou valores inválidos", EMPTY);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorResponse> acessoNegado() {
        return erroPadrao(HttpStatus.FORBIDDEN, EMPTY);
    }

    @ExceptionHandler({CanteiroNotFoundException.class, FruticulturaNotFoundException.class,
            RecursoNaoEncontradoException.class, NoResourceFoundException.class, NoHandlerFoundException.class})
    public ResponseEntity<ApiErrorResponse> recursoNaoEncontrado() {
        return erroPadrao(HttpStatus.NOT_FOUND, EMPTY);
    }

    @ExceptionHandler({HttpRequestMethodNotSupportedException.class, HttpMediaTypeNotSupportedException.class,
            ResponseStatusException.class})
    public ResponseEntity<ApiErrorResponse> erroHttp(ErrorResponse exception) {
        return erroPadrao(exception.getStatusCode(), exception.getHeaders());
    }

    @ExceptionHandler(FruticulturaConflictException.class)
    public ResponseEntity<ApiErrorResponse> conflitoFruticultura(FruticulturaConflictException exception) {
        return conflito(exception.getCodigo());
    }

    @ExceptionHandler(CanteiroConflictException.class)
    public ResponseEntity<ApiErrorResponse> conflitoCanteiro(CanteiroConflictException exception) {
        return conflito(exception.getCodigo());
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ApiErrorResponse> conflitoConcorrencia() {
        return conflito(CODIGO_CONFLITO_VERSAO);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiErrorResponse> violacaoIntegridade(DataIntegrityViolationException exception) {
        Throwable causa = exception.getMostSpecificCause();
        if (causa instanceof SQLException sqlException
                && SQLSTATE_UNIQUE_VIOLATION.equals(sqlException.getSQLState())) {
            return switch (nomeRestricao(exception, sqlException)) {
                case "uk_plantas_pomar_quadra_posicao_ativa" -> conflito(CODIGO_POSICAO_OCUPADA);
                case "uk_quadras_pomar_codigo_ativo", "uk_plantas_pomar_quadra_codigo_ativa" ->
                        conflito(CODIGO_DUPLICADO);
                default -> conflitoIntegridade();
            };
        }
        return conflitoIntegridade();
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> erroInterno() {
        return erroPadrao(HttpStatus.INTERNAL_SERVER_ERROR, EMPTY);
    }

    private ResponseEntity<ApiErrorResponse> conflitoIntegridade() {
        return resposta(HttpStatus.CONFLICT, "CONFLITO_INTEGRIDADE",
                "Os dados informados violam uma restrição de integridade", EMPTY);
    }

    private String nomeRestricao(DataIntegrityViolationException exception, SQLException sqlException) {
        if (exception.getCause() instanceof ConstraintViolationException restricao
                && restricao.getConstraintName() != null) {
            return restricao.getConstraintName();
        }
        String mensagem = sqlException.getMessage();
        if (mensagem == null) {
            return "";
        }
        var nome = NOME_RESTRICAO_UNICA.matcher(mensagem.lines().findFirst().orElse(""));
        if (!nome.find()) {
            return "";
        }
        return nome.group(1) != null ? nome.group(1) : nome.group(2);
    }

    private ResponseEntity<ApiErrorResponse> conflito(String codigo) {
        return switch (codigo) {
            case CODIGO_CONFLITO_VERSAO -> resposta(HttpStatus.CONFLICT, codigo,
                    "O recurso foi alterado por outra sessão. Recarregue os dados antes de tentar novamente", EMPTY);
            case CODIGO_DUPLICADO -> resposta(HttpStatus.CONFLICT, codigo,
                    "Já existe um registro ativo com o identificador informado", EMPTY);
            case CODIGO_POSICAO_OCUPADA -> resposta(HttpStatus.CONFLICT, codigo,
                    "Já existe uma planta cadastrada nesta posição da quadra", EMPTY);
            default -> erroPadrao(HttpStatus.CONFLICT, EMPTY);
        };
    }

    private ResponseEntity<ApiErrorResponse> erroPadrao(HttpStatusCode status, HttpHeaders headers) {
        return switch (status.value()) {
            case 400 -> resposta(status, "DADOS_INVALIDOS", "Revise os dados enviados", headers);
            case 401 -> resposta(status, "AUTENTICACAO_NECESSARIA", "Autenticação necessária", headers);
            case 403 -> resposta(status, "ACESSO_NEGADO", "Acesso negado", headers);
            case 404 -> resposta(status, "RECURSO_NAO_ENCONTRADO", "Recurso não encontrado", headers);
            case 405 -> resposta(status, "METODO_NAO_SUPORTADO", "Método HTTP não suportado", headers);
            case 409 -> resposta(status, "CONFLITO_ESTADO", "O estado atual do recurso impede a operação", headers);
            case 415 -> resposta(status, "TIPO_MIDIA_NAO_SUPORTADO", "Tipo de mídia não suportado", headers);
            case 422 -> resposta(status, "REGRA_NEGOCIO", "A operação viola uma regra de negócio", headers);
            default -> status.is5xxServerError()
                    ? resposta(status, "ERRO_INTERNO", "Não foi possível concluir a operação", headers)
                    : resposta(status, "ERRO_REQUISICAO", "Não foi possível atender à requisição", headers);
        };
    }

    private ResponseEntity<ApiErrorResponse> resposta(
            HttpStatusCode status, String codigo, String mensagem, HttpHeaders headers
    ) {
        return ResponseEntity.status(status).headers(headers).contentType(MediaType.APPLICATION_JSON)
                .body(ApiErrorResponse.of(codigo, mensagem));
    }
}
