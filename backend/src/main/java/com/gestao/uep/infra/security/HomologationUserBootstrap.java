package com.gestao.uep.infra.security;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.LoginDTO;
import com.gestao.uep.services.EmailInstitucionalService;
import jakarta.validation.Validator;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Optional;

/**
 * Creates only the disposable accounts used by the full-stack homologation profile.
 *
 * The profile guard is intentional: these credentials are supplied by the isolated
 * Compose environment and must never be provisioned in production.
 */
@Component
@Profile("homologation")
public class HomologationUserBootstrap implements ApplicationRunner {

    private static final int MAX_PASSWORD_BYTES = 72;

    private final Environment environment;
    private final JdbcTemplate jdbc;
    private final UsuarioRepository usuarios;
    private final EmailInstitucionalService emails;
    private final PasswordEncoder passwordEncoder;
    private final Validator validator;

    public HomologationUserBootstrap(
            Environment environment,
            JdbcTemplate jdbc,
            UsuarioRepository usuarios,
            EmailInstitucionalService emails,
            PasswordEncoder passwordEncoder,
            Validator validator
    ) {
        this.environment = environment;
        this.jdbc = jdbc;
        this.usuarios = usuarios;
        this.emails = emails;
        this.passwordEncoder = passwordEncoder;
        this.validator = validator;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        jdbc.execute("LOCK TABLE usuarios IN SHARE ROW EXCLUSIVE MODE");
        provision("LOCAL_ADMIN", "Admin Homologacao", UsuarioRole.ADMIN, null);
        provision("LOCAL_PROFESSOR_OLERICULTURA", "Professor Olericultura",
                UsuarioRole.PROFESSOR, "olericultura");
        provision("LOCAL_PROFESSOR_FRUTICULTURA", "Professor Fruticultura",
                UsuarioRole.PROFESSOR, "fruticultura");
        provision("LOCAL_ALUNO", "Aluno Homologacao", UsuarioRole.ALUNO, null);
    }

    private void provision(String prefix, String defaultName, UsuarioRole expectedRole, String expectedUep) {
        String rawEmail = environment.getProperty(prefix + "_EMAIL");
        String password = environment.getProperty(prefix + "_PASSWORD");
        boolean emailMissing = rawEmail == null || rawEmail.isBlank();
        boolean passwordMissing = password == null || password.isBlank();

        if (emailMissing && passwordMissing) {
            return;
        }
        if (emailMissing || passwordMissing) {
            throw new IllegalStateException(prefix + "_EMAIL e " + prefix + "_PASSWORD devem ser informados juntos");
        }

        String email = emails.normalizar(rawEmail);
        String name = Optional.ofNullable(environment.getProperty(prefix + "_NAME"))
                .map(String::trim)
                .filter(value -> !value.isBlank())
                .orElse(defaultName);

        if (email.length() > 255
                || !validator.validate(new LoginDTO(email, password)).isEmpty()
                || password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new IllegalStateException("Confira o e-mail de " + prefix
                    + " e o limite de 72 bytes da senha");
        }

        validateInstitutionalEmail(email, expectedRole, prefix);

        Usuario existing = usuarios.findByEmail(email);
        if (existing != null) {
            if (existing.getRole() != expectedRole) {
                throw new IllegalStateException("O e-mail de " + prefix + " ja esta em uso por outro papel");
            }
            if (expectedUep != null && !expectedUep.equals(existing.getUep())) {
                throw new IllegalStateException("A conta de " + prefix + " possui uma UEP diferente da esperada");
            }
            if (expectedUep == null && existing.getUep() != null) {
                throw new IllegalStateException("A conta de " + prefix + " nao deve possuir UEP");
            }
            if (!existing.isEnabled()) {
                throw new IllegalStateException("A conta de " + prefix + " existente esta inativa ou nao verificada");
            }
            return;
        }

        Usuario created = new Usuario(name, email, passwordEncoder.encode(password), expectedRole, true);
        if (expectedUep != null) {
            created.alterarUep(expectedUep);
        }
        usuarios.save(created);
    }

    private void validateInstitutionalEmail(String email, UsuarioRole expectedRole, String prefix) {
        if (expectedRole == UsuarioRole.ADMIN) {
            if (!emails.aceitaEmailDocenteAdministrativo(email)) {
                throw new IllegalStateException(prefix + " deve usar um e-mail institucional administrativo");
            }
            return;
        }

        UsuarioRole detectedRole = emails.identificarPapel(email).orElseThrow(() ->
                new IllegalStateException(prefix + " deve usar um e-mail institucional permitido"));
        if (detectedRole != expectedRole) {
            throw new IllegalStateException(prefix + " deve usar um e-mail de " + expectedRole.name());
        }
    }
}
