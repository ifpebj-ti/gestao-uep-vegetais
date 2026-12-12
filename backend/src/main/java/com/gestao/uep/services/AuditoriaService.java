package com.gestao.uep.services;

import com.gestao.uep.domain.auditoria.EventoAuditoria;
import com.gestao.uep.domain.auditoria.EventoAuditoriaRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.infra.auditoria.RequestId;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.lang.reflect.Array;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.text.Normalizer;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class AuditoriaService {

    private static final Logger log = LoggerFactory.getLogger(AuditoriaService.class);

    private static final Set<String> TERMOS_SENSIVEIS = Set.of(
            "senha", "password", "hash", "token", "jwt", "secret", "segredo",
            "authorization", "autorizacao", "body", "corpo", "email", "name", "nome",
            "credential", "credencial", "cookie", "query", "header", "cabecalho"
    );
    private static final String LIMITE_CAMEL_CASE = "(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])";
    private static final Pattern PALAVRA_IP = Pattern.compile(
            "(?:(?<![a-zA-Z0-9])|" + LIMITE_CAMEL_CASE + ")"
                    + "(?i:ip(?:v[46])?)"
                    + "(?:(?![a-zA-Z0-9])|" + LIMITE_CAMEL_CASE + ")");
    private static final Pattern CHAVE_IP_COMPOSTA = Pattern.compile(
            "(?:request|client|user|public|private|internal|external|remote|local|source|destination|proxy"
                    + "|usuario|publico|privado|interno|externo|endereco|origem|destino)?"
                    + "ip(?:v[46])?(?:address|endereco|origem|destino)?");

    private final EventoAuditoriaRepository repository;
    private final Clock clock;

    public AuditoriaService(EventoAuditoriaRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public EventoAuditoria registrar(
            Usuario ator, String acao, String tipoRecurso, String recursoId,
            Map<String, Object> antes, Map<String, Object> depois, String resultado
    ) {
        return gravar(RequestId.validarOuGerar(MDC.get(RequestId.MDC_KEY)), ator == null ? null : ator.getId(),
                ator == null ? "ANONYMOUS" : ator.getRole().name(), acao, tipoRecurso, recursoId,
                antes, depois, resultado);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void registrarSistema(String acao, String tipoRecurso, String recursoId,
                                Map<String, Object> antes, Map<String, Object> depois, String resultado) {
        gravar(RequestId.validarOuGerar(MDC.get(RequestId.MDC_KEY)), null, "SYSTEM", acao, tipoRecurso,
                recursoId, antes, depois, resultado);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void registrarResultadoEnvio(EventoAuditoria solicitacao, String acao, boolean enviado) {
        gravar(solicitacao.getRequestId(), solicitacao.getAtorId(), solicitacao.getAtorPapel(), acao,
                solicitacao.getTipoRecurso(), solicitacao.getRecursoId(), null, null, enviado ? "SUCESSO" : "FALHA");
    }

    private EventoAuditoria gravar(String requestId, UUID atorId, String atorPapel, String acao,
                                   String tipoRecurso, String recursoId, Map<String, Object> antes,
                                   Map<String, Object> depois, String resultado) {
        Map<String, Object> snapshotAntes = copiarSnapshot(antes, new IdentityHashMap<>());
        Map<String, Object> snapshotDepois = copiarSnapshot(depois, new IdentityHashMap<>());
        EventoAuditoria evento = repository.save(new EventoAuditoria(
                clock.instant(), requestId, atorId, atorPapel,
                acao, tipoRecurso, recursoId, resultado, snapshotAntes, snapshotDepois
        ));

        UUID eventoId = evento.getId();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                log.atInfo()
                        .addKeyValue("auditEventId", eventoId)
                        .addKeyValue("requestId", requestId)
                        .addKeyValue("action", acao)
                        .addKeyValue("resourceType", tipoRecurso)
                        .addKeyValue("resourceId", recursoId)
                        .log("Evento de auditoria gravado");
            }
        });
        return evento;
    }

    private Map<String, Object> copiarSnapshot(Map<?, ?> snapshot, Map<Object, Boolean> visitados) {
        if (snapshot == null) {
            return null;
        }
        marcarVisitado(snapshot, visitados);
        Map<String, Object> copia = new LinkedHashMap<>();
        snapshot.forEach((chave, valor) -> {
            if (!(chave instanceof String texto) || chaveSensivel(texto)) {
                throw new IllegalArgumentException("Chave inválida no snapshot de auditoria");
            }
            copia.put(texto, copiarValor(valor, visitados));
        });
        visitados.remove(snapshot);
        return Collections.unmodifiableMap(copia);
    }

    private boolean chaveSensivel(String chave) {
        String normalizada = Normalizer.normalize(chave, Normalizer.Form.NFKD).replaceAll("\\p{M}", "");
        String compacta = normalizada.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        return TERMOS_SENSIVEIS.stream().anyMatch(compacta::contains)
                || CHAVE_IP_COMPOSTA.matcher(compacta).matches()
                || PALAVRA_IP.matcher(normalizada).find();
    }

    private Object copiarValor(Object valor, Map<Object, Boolean> visitados) {
        if (valor == null || valor instanceof String || valor instanceof Boolean
                || valor instanceof Byte || valor instanceof Short || valor instanceof Integer || valor instanceof Long
                || valor instanceof BigInteger || valor instanceof BigDecimal
                || (valor instanceof Double numero && Double.isFinite(numero))
                || (valor instanceof Float numero && Float.isFinite(numero))) {
            return valor;
        }
        if (valor instanceof UUID id) {
            return id.toString();
        }
        if (valor instanceof Enum<?> opcao) {
            return opcao.name();
        }
        if (valor instanceof Map<?, ?> mapa) {
            return copiarSnapshot(mapa, visitados);
        }
        if (valor instanceof List<?> || valor.getClass().isArray()) {
            return copiarLista(valor, visitados);
        }
        throw new IllegalArgumentException("Valor incompatível com JSON no snapshot de auditoria");
    }

    private List<Object> copiarLista(Object valor, Map<Object, Boolean> visitados) {
        marcarVisitado(valor, visitados);
        List<Object> copia = new ArrayList<>();
        if (valor instanceof List<?> lista) {
            for (Object item : lista) {
                copia.add(copiarValor(item, visitados));
            }
        } else {
            for (int indice = 0; indice < Array.getLength(valor); indice++) {
                copia.add(copiarValor(Array.get(valor, indice), visitados));
            }
        }
        visitados.remove(valor);
        return Collections.unmodifiableList(copia);
    }

    private void marcarVisitado(Object valor, Map<Object, Boolean> visitados) {
        if (visitados.put(valor, true) != null) {
            throw new IllegalArgumentException("Referência cíclica no snapshot de auditoria");
        }
    }
}
