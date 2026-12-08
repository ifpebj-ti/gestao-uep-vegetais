package com.gestao.uep.integration;

import com.gestao.uep.domain.cultivo.ModeloCultivoRepository;
import com.gestao.uep.domain.cultivo.UnidadeProducao;
import com.gestao.uep.domain.cultivo.dto.AtualizarModeloCultivoDTO;
import com.gestao.uep.domain.cultivo.dto.ModeloCultivoDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.ModeloCultivoService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("integration")
class ModeloCultivoConcorrenciaIT {

    @Autowired private ModeloCultivoService service;
    @Autowired private ModeloCultivoRepository modeloRepository;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void duasCriacoesConcorrentesIdenticasRetornamMesmoModelo() throws Exception {
        String sufixo = Long.toUnsignedString(System.nanoTime());
        String cultura = "Concorrencia " + sufixo;
        Usuario professor = new Usuario(
                "Professor concorrente " + sufixo,
                "concorrencia." + sufixo + "@example.test",
                "integration-hash",
                UsuarioRole.PROFESSOR,
                true
        );
        professor.alterarUep("olericultura");
        professor = usuarioRepository.saveAndFlush(professor);

        AtualizarModeloCultivoDTO payload = new AtualizarModeloCultivoDTO(
                cultura, "Variedade", "Folhosa", 45,
                new BigDecimal("0.30"), new BigDecimal("0.30"),
                new BigDecimal("0.20"), null, new BigDecimal("0.20"),
                UnidadeProducao.KG, BigDecimal.ONE, true, null, null
        );
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch prontos = new CountDownLatch(2);
        CountDownLatch inicio = new CountDownLatch(1);
        Usuario autor = professor;

        try {
            var criar = (java.util.concurrent.Callable<ModeloCultivoDTO>) () -> {
                prontos.countDown();
                if (!inicio.await(Duration.ofSeconds(10).toMillis(), TimeUnit.MILLISECONDS)) {
                    throw new IllegalStateException("As duas tarefas não iniciaram no prazo");
                }
                return service.criar(payload, autor);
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
}
