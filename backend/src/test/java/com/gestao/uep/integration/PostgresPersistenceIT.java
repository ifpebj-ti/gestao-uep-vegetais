package com.gestao.uep.integration;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("integration")
class PostgresPersistenceIT {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private CanteiroRepository canteiroRepository;

    @Test
    void appliesFlywayMigrationsAndPersistsCanteiroInPostgres() {
        Integer appliedMigrations = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE success = TRUE",
                Integer.class
        );

        assertThat(appliedMigrations).isGreaterThanOrEqualTo(21);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' "
                        + "AND table_name IN ('turmas', 'turma_alunos', 'terrenos_uep')",
                Integer.class
        )).isEqualTo(3);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' "
                        + "AND table_name = 'uep_responsaveis'",
                Integer.class
        )).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM canteiros WHERE uep = 'olericultura' AND ativo = TRUE",
                Integer.class
        )).isGreaterThanOrEqualTo(31);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT tipo FROM canteiros WHERE id = 'minhocario'",
                String.class
        )).isEqualTo("MINHOCARIO");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT largura_m FROM terrenos_uep WHERE uep = 'olericultura'",
                java.math.BigDecimal.class
        )).isEqualByComparingTo("32.00");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes "
                        + "WHERE schemaname = 'public' AND indexname IN ('uk_canteiros_uep_codigo_ativo', 'idx_canteiros_uep_ativo')",
                Integer.class
        )).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.table_constraints "
                        + "WHERE table_schema = 'public' AND table_name = 'turmas' "
                        + "AND constraint_name = 'ck_turmas_uep' AND constraint_type = 'CHECK'",
                Integer.class
        )).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.table_constraints "
                        + "WHERE table_schema = 'public' AND table_name = 'turma_alunos' "
                        + "AND constraint_type = 'FOREIGN KEY'",
                Integer.class
        )).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'canteiros'",
                Integer.class
        )).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT is_nullable FROM information_schema.columns "
                        + "WHERE table_schema = 'public' AND table_name = 'canteiros' AND column_name = 'uep'",
                String.class
        )).isEqualTo("NO");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT is_nullable FROM information_schema.columns "
                        + "WHERE table_schema = 'public' AND table_name = 'modelos_cultivo' AND column_name = 'uep'",
                String.class
        )).isEqualTo("NO");

        // Backfill de registros legados (V3 e V5) para olericultura
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM canteiros WHERE uep IS NULL",
                Integer.class
        )).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT uep FROM canteiros WHERE id = 'c-01'",
                String.class
        )).isEqualTo("olericultura");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM modelos_cultivo WHERE uep IS NULL",
                Integer.class
        )).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT uep FROM modelos_cultivo WHERE id = '00000000-0000-0000-0000-000000000501'",
                String.class
        )).isEqualTo("olericultura");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT variedade FROM modelos_cultivo WHERE id = '00000000-0000-0000-0000-000000000501'",
                String.class
        )).isNotEqualTo(jdbcTemplate.queryForObject(
                "SELECT variedade FROM modelos_cultivo WHERE id = '00000000-0000-0000-0000-000000000502'",
                String.class
        ));

        // Constraints e indices criados pela V15
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.table_constraints "
                        + "WHERE table_schema = 'public' AND table_name = 'canteiros' "
                        + "AND constraint_name = 'ck_canteiros_uep' AND constraint_type = 'CHECK'",
                Integer.class
        )).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.table_constraints "
                        + "WHERE table_schema = 'public' AND table_name = 'modelos_cultivo' "
                        + "AND constraint_name = 'ck_modelos_cultivo_uep' AND constraint_type = 'CHECK'",
                Integer.class
        )).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes "
                        + "WHERE schemaname = 'public' AND indexname IN ('idx_canteiros_uep', 'idx_modelos_cultivo_uep')",
                Integer.class
        )).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes "
                        + "WHERE schemaname = 'public' AND indexname = 'uk_modelos_cultivo_identidade'",
                Integer.class
        )).isEqualTo(1);

        // Constraints rejeitam UEP invalida e nula
        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE canteiros SET uep = 'invalida' WHERE id = 'c-01'"
        )).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE modelos_cultivo SET uep = 'invalida' WHERE id = '00000000-0000-0000-0000-000000000501'"
        )).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE canteiros SET uep = NULL WHERE id = 'c-01'"
        )).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE modelos_cultivo SET uep = NULL WHERE id = '00000000-0000-0000-0000-000000000501'"
        )).isInstanceOf(DataIntegrityViolationException.class);

        Canteiro canteiro = new Canteiro("it-postgres", "ITPG", "Canteiro de integração");
        canteiroRepository.saveAndFlush(canteiro);

        assertThat(canteiroRepository.findById("it-postgres"))
                .isPresent()
                .get()
                .extracting(Canteiro::getCodigo, Canteiro::getNome, Canteiro::getUep)
                .containsExactly("ITPG", "Canteiro de integração", "olericultura");

        Canteiro fruticultura = new Canteiro("it-postgres-frut", "ITFR", "Pomar de integração", "fruticultura");
        canteiroRepository.saveAndFlush(fruticultura);

        assertThat(canteiroRepository.findById("it-postgres-frut"))
                .isPresent()
                .get()
                .extracting(Canteiro::getCodigo, Canteiro::getUep)
                .containsExactly("ITFR", "fruticultura");
    }
}
