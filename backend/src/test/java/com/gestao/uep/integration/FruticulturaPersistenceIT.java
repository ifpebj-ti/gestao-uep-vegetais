package com.gestao.uep.integration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("integration")
class FruticulturaPersistenceIT {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void aplicaMigrationEImportaBootstrapDoPomar() {
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '16' AND success = TRUE",
                Integer.class
        )).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM quadras_pomar WHERE ativo = TRUE",
                Integer.class
        )).isGreaterThanOrEqualTo(14);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM equipamentos_pomar WHERE ativo = TRUE",
                Integer.class
        )).isEqualTo(10);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.table_constraints "
                        + "WHERE table_name = 'quadras_pomar' AND constraint_name = 'ck_quadra_pomar_uep'",
                Integer.class
        )).isEqualTo(1);
    }
}
