package com.gestao.uep.integration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("integration")
class SeededTestAccountsIT {

    private static final Map<String, String> EXPECTED_ROLES = Map.of(
            "aluno.homologacao@discente.ifpe.edu.br", "ALUNO",
            "professor.olericultura@belojardim.ifpe.edu.br", "PROFESSOR",
            "professor.fruticultura@belojardim.ifpe.edu.br", "PROFESSOR",
            "admin.homologacao@belojardim.ifpe.edu.br", "ADMIN"
    );

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void flywaySeedsTheFourProfilesWithHashedTemporaryPasswordsAndForcedRotation() {
        Map<String, AccountState> accounts = new HashMap<>();
        jdbcTemplate.query(
                """
                        SELECT email, role, senha, email_verificado, ativo,
                               troca_senha_obrigatoria, uep
                        FROM usuarios
                        WHERE email IN (?, ?, ?, ?)
                        """,
                rs -> {
                    accounts.put(rs.getString("email"), new AccountState(
                            rs.getString("role"),
                            rs.getString("senha"),
                            rs.getBoolean("email_verificado"),
                            rs.getBoolean("ativo"),
                            rs.getBoolean("troca_senha_obrigatoria"),
                            rs.getString("uep")
                    ));
                },
                EXPECTED_ROLES.keySet().toArray()
        );

        assertThat(accounts).containsOnlyKeys(EXPECTED_ROLES.keySet().toArray(String[]::new));
        EXPECTED_ROLES.forEach((email, role) -> {
            AccountState account = accounts.get(email);
            assertThat(account.role()).isEqualTo(role);
            assertThat(account.passwordHash()).matches("^\\$2[aby]\\$10\\$[./A-Za-z0-9]{53}$");
            assertThat(account.emailVerified()).isTrue();
            assertThat(account.active()).isTrue();
            assertThat(account.mustChangePassword()).isTrue();
        });
        assertThat(accounts.get("aluno.homologacao@discente.ifpe.edu.br").uep()).isNull();
        assertThat(accounts.get("professor.olericultura@belojardim.ifpe.edu.br").uep()).isEqualTo("olericultura");
        assertThat(accounts.get("professor.fruticultura@belojardim.ifpe.edu.br").uep()).isEqualTo("fruticultura");
        assertThat(accounts.get("admin.homologacao@belojardim.ifpe.edu.br").uep()).isNull();
    }

    private record AccountState(
            String role,
            String passwordHash,
            boolean emailVerified,
            boolean active,
            boolean mustChangePassword,
            String uep
    ) {
    }
}
