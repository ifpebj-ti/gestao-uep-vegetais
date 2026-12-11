package com.gestao.uep.integration;

import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.infra.auditoria.RequestId;
import com.gestao.uep.services.FruticulturaService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

@SpringBootTest
@ActiveProfiles("integration")
class QuadraResponsaveisConcorrenciaIT {

    @Autowired private FruticulturaService pomar;
    @Autowired private UsuarioRepository usuarios;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactionManager;

    private final List<UUID> usuariosDeTeste = new ArrayList<>();
    private String quadraId;

    @AfterEach
    void limpar() {
        MDC.remove(RequestId.MDC_KEY);
        if (quadraId != null) {
            jdbc.update("DELETE FROM eventos_auditoria WHERE tipo_recurso = 'quadra_pomar' AND recurso_id = ?", quadraId);
            jdbc.update("DELETE FROM quadras_pomar WHERE id = ?", quadraId);
        }
        usuarios.deleteAllById(usuariosDeTeste);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void segundaTrocaOuRemocaoAuditaEquipeQueAPrimeiraTransacaoConfirmou(boolean remover) throws Exception {
        Usuario professor = criarProfessorFruticultura();
        Usuario primeiro = criarUsuario(UsuarioRole.ALUNO);
        Usuario segundo = criarUsuario(UsuarioRole.ALUNO);
        quadraId = pomar.criarQuadra(new QuadraPomarInputDTO(
                UUID.randomUUID().toString().substring(0, 12), "Quadra IT", TipoQuadraPomar.FRUTEIRA, TipoFruteira.GOIABA,
                List.of("Goiaba"), 1, 1, 2, 2, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE,
                BigDecimal.ZERO, null), professor).id();

        String request1 = UUID.randomUUID().toString();
        String request2 = UUID.randomUUID().toString();
        var transacoes = new TransactionTemplate(transactionManager);
        var pidConcorrente = new CompletableFuture<Integer>();
        try (var executor = Executors.newSingleThreadExecutor()) {
            Future<?> concorrente = transacoes.execute(status -> {
                MDC.put(RequestId.MDC_KEY, request1);
                substituir(primeiro, professor);
                int pidPrimeiro = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                var futuro = executor.submit(() -> {
                    try (var contexto = MDC.putCloseable(RequestId.MDC_KEY, request2)) {
                        transacoes.executeWithoutResult(tx -> {
                            pidConcorrente.complete(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                            if (remover) pomar.removerQuadra(quadraId, professor);
                            else substituir(segundo, professor);
                        });
                    }
                });
                int pidSegundo = pidConcorrente.orTimeout(10, TimeUnit.SECONDS).join();
                // Só confirma a primeira transação quando o PostgreSQL confirma a contenção real.
                await().pollInSameThread().atMost(Duration.ofSeconds(10)).until(() -> jdbc.queryForObject(
                        "SELECT ? = ANY(pg_blocking_pids(?))", Boolean.class, pidPrimeiro, pidSegundo));
                return futuro;
            });
            concorrente.get(10, TimeUnit.SECONDS);
        }

        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM eventos_auditoria primeiro JOIN eventos_auditoria segundo
                  ON segundo.recurso_id = primeiro.recurso_id AND segundo.tipo_recurso = primeiro.tipo_recurso
                 WHERE primeiro.recurso_id = ? AND primeiro.tipo_recurso = 'quadra_pomar'
                   AND primeiro.request_id = ? AND segundo.request_id = ?
                   AND primeiro.acao = 'quadra_pomar.responsaveis.alterados' AND segundo.acao = ?
                   AND primeiro.antes -> 'alunoIds' = '[]'::jsonb
                   AND primeiro.depois -> 'alunoIds' = jsonb_build_array(cast(? as uuid))
                   AND primeiro.depois -> 'alunoIds' = segundo.antes -> 'alunoIds'
                   AND segundo.depois -> 'alunoIds' = coalesce(
                     (SELECT jsonb_agg(usuario_id) FROM quadra_pomar_responsaveis WHERE quadra_id = ?), '[]'::jsonb)
                """, Integer.class, quadraId, request1, request2,
                remover ? "quadra_pomar.removida" : "quadra_pomar.responsaveis.alterados",
                primeiro.getId(), quadraId)).isEqualTo(1);
        assertThat(jdbc.queryForList("SELECT usuario_id FROM quadra_pomar_responsaveis WHERE quadra_id = ?",
                UUID.class, quadraId)).isEqualTo(remover ? List.of() : List.of(segundo.getId()));
        assertThat(jdbc.queryForObject("SELECT ativo FROM quadras_pomar WHERE id = ?", Boolean.class, quadraId))
                .isEqualTo(!remover);
    }

    private void substituir(Usuario aluno, Usuario admin) {
        pomar.substituirResponsaveis(quadraId, new QuadraPomarResponsaveisDTO(List.of(aluno.getId())), admin);
    }

    private Usuario criarProfessorFruticultura() {
        Usuario professor = new Usuario("Teste IT", UUID.randomUUID() + "@example.test",
                "hash-teste", UsuarioRole.PROFESSOR, true);
        professor.alterarUep("fruticultura");
        Usuario salvo = usuarios.saveAndFlush(professor);
        usuariosDeTeste.add(salvo.getId());
        return salvo;
    }

    private Usuario criarUsuario(UsuarioRole papel) {
        Usuario salvo = usuarios.saveAndFlush(new Usuario("Teste IT", UUID.randomUUID() + "@example.test",
                "hash-teste", papel));
        usuariosDeTeste.add(salvo.getId());
        return salvo;
    }
}
