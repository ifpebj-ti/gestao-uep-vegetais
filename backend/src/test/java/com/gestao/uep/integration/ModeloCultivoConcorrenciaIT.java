package com.gestao.uep.integration;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisRespostaDTO;
import com.gestao.uep.domain.cultivo.ModeloCultivoRepository;
import com.gestao.uep.domain.cultivo.UnidadeProducao;
import com.gestao.uep.domain.cultivo.dto.AtualizarModeloCultivoDTO;
import com.gestao.uep.domain.cultivo.dto.ModeloCultivoDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.CanteiroService;
import com.gestao.uep.services.ModeloCultivoService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("integration")
class ModeloCultivoConcorrenciaIT {

    @Autowired private ModeloCultivoService service;
    @Autowired private CanteiroService canteiroService;
    @Autowired private ModeloCultivoRepository modeloRepository;
    @Autowired private CanteiroRepository canteiroRepository;
    @Autowired private CanteiroResponsavelRepository responsavelRepository;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private TransactionTemplate transactionTemplate;

    @Test
    void duasCriacoesConcorrentesIdenticasRetornamMesmoModelo() throws Exception {
        String sufixo = Long.toUnsignedString(System.nanoTime());
        String cultura = "Concorrencia " + sufixo;
        Usuario professor = criarProfessorOlericultura(sufixo);

        AtualizarModeloCultivoDTO payload = payloadModelo(cultura, "Variedade", 45, null);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch prontos = new CountDownLatch(2);
        CountDownLatch inicio = new CountDownLatch(1);

        try {
            Callable<ModeloCultivoDTO> criar = () -> {
                prontos.countDown();
                if (!inicio.await(Duration.ofSeconds(10).toMillis(), TimeUnit.MILLISECONDS)) {
                    throw new IllegalStateException("As duas tarefas não iniciaram no prazo");
                }
                return service.criar(payload, professor);
            };
            Future<ModeloCultivoDTO> primeira = executor.submit(criar);
            Future<ModeloCultivoDTO> segunda = executor.submit(criar);

            assertThat(prontos.await(10, TimeUnit.SECONDS)).isTrue();
            inicio.countDown();
            ModeloCultivoDTO resultado1 = primeira.get(20, TimeUnit.SECONDS);
            ModeloCultivoDTO resultado2 = segunda.get(20, TimeUnit.SECONDS);

            assertThat(resultado1.id()).isEqualTo(resultado2.id());
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM modelos_cultivo WHERE uep = 'olericultura' AND cultura = ?",
                    Integer.class, cultura
            )).isEqualTo(1);
        } finally {
            inicio.countDown();
            executor.shutdownNow();
            modeloRepository.findByIdentidade("olericultura", cultura, "Variedade")
                    .ifPresent(modeloRepository::delete);
            usuarioRepository.deleteById(professor.getId());
        }
    }

    @Test
    void atualizacaoRetornaVersaoPersistidaEPermiteSegundaEdicaoConsecutiva() {
        String sufixo = Long.toUnsignedString(System.nanoTime());
        String cultura = "Sequencial " + sufixo;
        Usuario professor = criarProfessorOlericultura(sufixo);

        try {
            ModeloCultivoDTO criado = service.criar(payloadModelo(cultura, "V1", 40, null), professor);
            assertThat(criado.versao()).isEqualTo(0L);

            ModeloCultivoDTO edicao1 = service.atualizar(
                    criado.id(), payloadModelo(cultura, "V1", 60, criado.versao()), professor);
            assertThat(edicao1.versao()).isEqualTo(1L);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT versao FROM modelos_cultivo WHERE id = ?", Long.class, criado.id()
            )).isEqualTo(1L);

            ModeloCultivoDTO edicao2 = service.atualizar(
                    criado.id(), payloadModelo(cultura, "V1", 75, edicao1.versao()), professor);
            assertThat(edicao2.versao()).isEqualTo(2L);
            assertThat(edicao2.cicloDias()).isEqualTo(75);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT versao FROM modelos_cultivo WHERE id = ?", Long.class, criado.id()
            )).isEqualTo(2L);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT ciclo_dias FROM modelos_cultivo WHERE id = ?", Integer.class, criado.id()
            )).isEqualTo(75);

            assertThatThrownBy(() -> service.atualizar(
                    criado.id(), payloadModelo(cultura, "V1", 90, 0L), professor))
                    .isInstanceOf(ResponseStatusException.class)
                    .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                    .isEqualTo(HttpStatus.CONFLICT);
        } finally {
            modeloRepository.findByIdentidade("olericultura", cultura, "V1")
                    .ifPresent(modeloRepository::delete);
            usuarioRepository.deleteById(professor.getId());
        }
    }

    @Test
    void duasEdicoesConcorrentesDoMesmoModeloComMesmaVersaoResultamEmUmSucessoEUm409() throws Exception {
        String sufixo = Long.toUnsignedString(System.nanoTime());
        String cultura = "EdicaoConcorrente " + sufixo;
        Usuario professor = criarProfessorOlericultura(sufixo);
        ModeloCultivoDTO criado = service.criar(payloadModelo(cultura, "V1", 40, null), professor);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch prontos = new CountDownLatch(2);
        CountDownLatch inicio = new CountDownLatch(1);

        try {
            Callable<ModeloCultivoDTO> editar60 = () -> {
                prontos.countDown();
                if (!inicio.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout barreira");
                return service.atualizar(criado.id(), payloadModelo(cultura, "V1", 60, 0L), professor);
            };
            Callable<ModeloCultivoDTO> editar90 = () -> {
                prontos.countDown();
                if (!inicio.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout barreira");
                return service.atualizar(criado.id(), payloadModelo(cultura, "V1", 90, 0L), professor);
            };

            Future<ModeloCultivoDTO> f1 = executor.submit(editar60);
            Future<ModeloCultivoDTO> f2 = executor.submit(editar90);

            assertThat(prontos.await(10, TimeUnit.SECONDS)).isTrue();
            inicio.countDown();

            List<ModeloCultivoDTO> sucessos = new ArrayList<>();
            List<Throwable> conflitos = new ArrayList<>();
            for (Future<ModeloCultivoDTO> futuro : List.of(f1, f2)) {
                try {
                    sucessos.add(futuro.get(20, TimeUnit.SECONDS));
                } catch (ExecutionException e) {
                    Throwable causa = e.getCause();
                    assertThat(causa).satisfiesAnyOf(
                            c -> assertThat(c).isInstanceOf(ObjectOptimisticLockingFailureException.class),
                            c -> {
                                assertThat(c).isInstanceOf(ResponseStatusException.class);
                                assertThat(((ResponseStatusException) c).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                            }
                    );
                    conflitos.add(causa);
                }
            }

            assertThat(sucessos).hasSize(1);
            assertThat(conflitos).hasSize(1);
            ModeloCultivoDTO vencedor = sucessos.getFirst();
            assertThat(vencedor.versao()).isEqualTo(1L);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT versao FROM modelos_cultivo WHERE id = ?", Long.class, criado.id()
            )).isEqualTo(1L);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT ciclo_dias FROM modelos_cultivo WHERE id = ?", Integer.class, criado.id()
            )).isEqualTo(vencedor.cicloDias());
        } finally {
            inicio.countDown();
            executor.shutdownNow();
            modeloRepository.findById(criado.id()).ifPresent(modeloRepository::delete);
            usuarioRepository.deleteById(professor.getId());
        }
    }

    @Test
    void duasCriacoesConcorrentesComMesmaIdentidadeEConteudoDivergenteResultamEmUmSucessoEUm409() throws Exception {
        String sufixo = Long.toUnsignedString(System.nanoTime());
        String cultura = "Divergente " + sufixo;
        Usuario professor = criarProfessorOlericultura(sufixo);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch prontos = new CountDownLatch(2);
        CountDownLatch inicio = new CountDownLatch(1);

        try {
            Callable<ModeloCultivoDTO> criar45 = () -> {
                prontos.countDown();
                if (!inicio.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout barreira");
                return service.criar(payloadModelo(cultura, "Unica", 45, null), professor);
            };
            Callable<ModeloCultivoDTO> criar90 = () -> {
                prontos.countDown();
                if (!inicio.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout barreira");
                return service.criar(payloadModelo(cultura, "Unica", 90, null), professor);
            };

            Future<ModeloCultivoDTO> f1 = executor.submit(criar45);
            Future<ModeloCultivoDTO> f2 = executor.submit(criar90);

            assertThat(prontos.await(10, TimeUnit.SECONDS)).isTrue();
            inicio.countDown();

            List<ModeloCultivoDTO> sucessos = new ArrayList<>();
            List<ResponseStatusException> conflitos = new ArrayList<>();
            for (Future<ModeloCultivoDTO> futuro : List.of(f1, f2)) {
                try {
                    sucessos.add(futuro.get(20, TimeUnit.SECONDS));
                } catch (ExecutionException e) {
                    assertThat(e.getCause()).isInstanceOf(ResponseStatusException.class);
                    ResponseStatusException rse = (ResponseStatusException) e.getCause();
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                    conflitos.add(rse);
                }
            }

            assertThat(sucessos).hasSize(1);
            assertThat(conflitos).hasSize(1);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM modelos_cultivo WHERE uep = 'olericultura' AND cultura = ?",
                    Integer.class, cultura
            )).isEqualTo(1);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT ciclo_dias FROM modelos_cultivo WHERE id = ?",
                    Integer.class, sucessos.getFirst().id()
            )).isEqualTo(sucessos.getFirst().cicloDias());
        } finally {
            inicio.countDown();
            executor.shutdownNow();
            modeloRepository.findByIdentidade("olericultura", cultura, "Unica")
                    .ifPresent(modeloRepository::delete);
            usuarioRepository.deleteById(professor.getId());
        }
    }

    @Test
    void duasSubstituicoesConcorrentesDeResponsaveisComMesmaVersaoResultamEmUmSucessoEUm409() throws Exception {
        String sufixo = Long.toUnsignedString(System.nanoTime());
        String canteiroId = "it-conc-resp-" + sufixo;
        Canteiro canteiro = canteiroRepository.saveAndFlush(
                new Canteiro(canteiroId, "CR" + sufixo.substring(Math.max(0, sufixo.length() - 6)),
                        "Canteiro Concorrencia " + sufixo, "olericultura"));
        Usuario professor = criarProfessorOlericultura("resp-" + sufixo);
        Usuario alunoA = criarAluno("a-" + sufixo);
        Usuario alunoB = criarAluno("b-" + sufixo);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch prontos = new CountDownLatch(2);
        CountDownLatch inicio = new CountDownLatch(1);

        try {
            Callable<ResponsaveisRespostaDTO> atribuirA = () -> {
                prontos.countDown();
                if (!inicio.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout barreira");
                return canteiroService.substituirResponsaveisComResposta(
                        canteiro.getId(), new ResponsaveisDTO(List.of(alunoA.getId()), 0L, false), professor);
            };
            Callable<ResponsaveisRespostaDTO> atribuirB = () -> {
                prontos.countDown();
                if (!inicio.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout barreira");
                return canteiroService.substituirResponsaveisComResposta(
                        canteiro.getId(), new ResponsaveisDTO(List.of(alunoB.getId()), 0L, false), professor);
            };

            Future<ResponsaveisRespostaDTO> f1 = executor.submit(atribuirA);
            Future<ResponsaveisRespostaDTO> f2 = executor.submit(atribuirB);

            assertThat(prontos.await(10, TimeUnit.SECONDS)).isTrue();
            inicio.countDown();

            List<ResponsaveisRespostaDTO> sucessos = new ArrayList<>();
            List<ResponseStatusException> conflitos = new ArrayList<>();
            for (Future<ResponsaveisRespostaDTO> futuro : List.of(f1, f2)) {
                try {
                    sucessos.add(futuro.get(20, TimeUnit.SECONDS));
                } catch (ExecutionException e) {
                    assertThat(e.getCause()).isInstanceOf(ResponseStatusException.class);
                    ResponseStatusException rse = (ResponseStatusException) e.getCause();
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                    conflitos.add(rse);
                }
            }

            assertThat(sucessos).hasSize(1);
            assertThat(conflitos).hasSize(1);
            ResponsaveisRespostaDTO vencedor = sucessos.getFirst();
            assertThat(vencedor.versao()).isEqualTo(1L);
            assertThat(vencedor.responsaveis()).hasSize(1);

            UUID idVencedor = vencedor.responsaveis().getFirst().id();
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT responsaveis_versao FROM canteiros WHERE id = ?", Long.class, canteiroId
            )).isEqualTo(1L);
            List<UUID> persistidos = jdbcTemplate.queryForList(
                    "SELECT usuario_id FROM canteiro_responsaveis WHERE canteiro_id = ? ORDER BY ordem",
                    UUID.class, canteiroId);
            assertThat(persistidos).containsExactly(idVencedor);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM historico_fichas_campo WHERE canteiro_id = ?",
                    Integer.class, canteiroId
            )).isEqualTo(1);
        } finally {
            inicio.countDown();
            executor.shutdownNow();
            limparCanteiroEUsuarios(List.of(canteiroId), List.of(alunoA.getId(), alunoB.getId(), professor.getId()));
        }
    }

    @Test
    void falhaParcialNaSubstituicaoDeResponsaveisFazRollbackPreservandoVinculosEVersao() {
        String sufixo = Long.toUnsignedString(System.nanoTime());
        String canteiroOlerId = "it-rb-oler-" + sufixo;
        String canteiroFrutId = "it-rb-frut-" + sufixo;
        String codSufixo = sufixo.substring(Math.max(0, sufixo.length() - 6));

        Canteiro canteiroOler = canteiroRepository.saveAndFlush(
                new Canteiro(canteiroOlerId, "RO" + codSufixo, "Canteiro Rollback Oler " + sufixo, "olericultura"));
        Canteiro canteiroFrut = canteiroRepository.saveAndFlush(
                new Canteiro(canteiroFrutId, "RF" + codSufixo, "Canteiro Rollback Frut " + sufixo, "fruticultura"));
        Usuario professor = criarProfessorOlericultura("rb-" + sufixo);
        Usuario alunoOriginal = criarAluno("orig-" + sufixo);
        Usuario alunoValidoNovo = criarAluno("novo-" + sufixo);
        Usuario alunoOutraUep = criarAluno("frut-" + sufixo);

        try {
            responsavelRepository.saveAndFlush(new CanteiroResponsavel(canteiroFrut, alunoOutraUep, (short) 1));
            ResponsaveisRespostaDTO estadoInicial = canteiroService.substituirResponsaveisComResposta(
                    canteiroOler.getId(),
                    new ResponsaveisDTO(List.of(alunoOriginal.getId()), 0L, false),
                    professor
            );
            assertThat(estadoInicial.versao()).isEqualTo(1L);
            Integer historicosAntes = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM historico_fichas_campo WHERE canteiro_id = ?",
                    Integer.class, canteiroOlerId);

            assertThatThrownBy(() -> canteiroService.substituirResponsaveisComResposta(
                    canteiroOler.getId(),
                    new ResponsaveisDTO(List.of(alunoValidoNovo.getId(), alunoOutraUep.getId()), 1L, false),
                    professor
            )).isInstanceOf(AccessDeniedException.class);

            assertThat(jdbcTemplate.queryForObject(
                    "SELECT responsaveis_versao FROM canteiros WHERE id = ?", Long.class, canteiroOlerId
            )).isEqualTo(1L);
            List<UUID> persistidos = jdbcTemplate.queryForList(
                    "SELECT usuario_id FROM canteiro_responsaveis WHERE canteiro_id = ? ORDER BY ordem",
                    UUID.class, canteiroOlerId);
            assertThat(persistidos).containsExactly(alunoOriginal.getId());
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM historico_fichas_campo WHERE canteiro_id = ?",
                    Integer.class, canteiroOlerId
            )).isEqualTo(historicosAntes);
        } finally {
            limparCanteiroEUsuarios(
                    List.of(canteiroOlerId, canteiroFrutId),
                    List.of(alunoOriginal.getId(), alunoValidoNovo.getId(), alunoOutraUep.getId(), professor.getId())
            );
        }
    }

    private Usuario criarProfessorOlericultura(String sufixo) {
        Usuario professor = new Usuario(
                "Professor concorrente " + sufixo,
                "concorrencia." + sufixo + "@example.test",
                "integration-hash",
                UsuarioRole.PROFESSOR,
                true
        );
        professor.alterarUep("olericultura");
        return usuarioRepository.saveAndFlush(professor);
    }

    private Usuario criarAluno(String sufixo) {
        return usuarioRepository.saveAndFlush(new Usuario(
                "Aluno concorrente " + sufixo,
                "aluno." + sufixo + "@discente.example.test",
                "integration-hash",
                UsuarioRole.ALUNO,
                true
        ));
    }

    private AtualizarModeloCultivoDTO payloadModelo(String cultura, String variedade, int cicloDias, Long versao) {
        return new AtualizarModeloCultivoDTO(
                cultura, variedade, "Folhosa", cicloDias,
                new BigDecimal("0.30"), new BigDecimal("0.30"),
                new BigDecimal("0.20"), null, new BigDecimal("0.20"),
                UnidadeProducao.KG, BigDecimal.ONE, true, null, versao
        );
    }

    private void limparCanteiroEUsuarios(List<String> canteiroIds, List<UUID> usuarioIds) {
        transactionTemplate.executeWithoutResult(status -> {
            jdbcTemplate.execute("SET LOCAL app.allow_history_purge = 'true'");
            for (String canteiroId : canteiroIds) {
                jdbcTemplate.update(
                        "DELETE FROM historico_fichas_campo_alteracoes WHERE evento_id IN "
                                + "(SELECT id FROM historico_fichas_campo WHERE canteiro_id = ?)",
                        canteiroId);
                jdbcTemplate.update("DELETE FROM historico_fichas_campo WHERE canteiro_id = ?", canteiroId);
                jdbcTemplate.update("DELETE FROM canteiro_responsaveis WHERE canteiro_id = ?", canteiroId);
                jdbcTemplate.update("DELETE FROM canteiros WHERE id = ?", canteiroId);
            }
            for (UUID usuarioId : usuarioIds) {
                jdbcTemplate.update("DELETE FROM usuarios WHERE id = ?", usuarioId);
            }
        });
    }
}
