package com.gestao.uep.infra.security;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.EmailInstitucionalService;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HomologationUserBootstrapTest {

    @Mock
    private Environment environment;

    @Mock
    private JdbcTemplate jdbc;

    @Mock
    private UsuarioRepository usuarios;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private Validator validator;

    @Test
    void provisionsAllConfiguredProfilesWithExpectedRolesAndUeps() {
        Map<String, String> properties = propertiesForAllProfiles();
        when(environment.getProperty(anyString())).thenAnswer(invocation ->
                properties.get(invocation.getArgument(0)));
        when(validator.validate(any())).thenReturn(Set.of());
        when(passwordEncoder.encode(anyString())).thenAnswer(invocation ->
                "encoded-" + invocation.getArgument(0, String.class));
        when(usuarios.findByEmail(anyString())).thenReturn(null);

        HomologationUserBootstrap bootstrap = new HomologationUserBootstrap(
                environment,
                jdbc,
                usuarios,
                new EmailInstitucionalService(),
                passwordEncoder,
                validator
        );

        bootstrap.run(new DefaultApplicationArguments(new String[0]));

        ArgumentCaptor<Usuario> captor = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarios, org.mockito.Mockito.times(4)).save(captor.capture());
        Map<String, Usuario> created = captor.getAllValues().stream()
                .collect(java.util.stream.Collectors.toMap(Usuario::getUsername, usuario -> usuario));

        assertEquals(UsuarioRole.ADMIN, created.get("admin@belojardim.ifpe.edu.br").getRole());
        assertEquals(UsuarioRole.PROFESSOR, created.get("professor.olericultura@belojardim.ifpe.edu.br").getRole());
        assertEquals("olericultura", created.get("professor.olericultura@belojardim.ifpe.edu.br").getUep());
        assertEquals(UsuarioRole.PROFESSOR, created.get("professor.fruticultura@belojardim.ifpe.edu.br").getRole());
        assertEquals("fruticultura", created.get("professor.fruticultura@belojardim.ifpe.edu.br").getUep());
        assertEquals(UsuarioRole.ALUNO, created.get("aluno@discente.ifpe.edu.br").getRole());
        assertTrue(created.values().stream().allMatch(Usuario::isEnabled));
    }

    @Test
    void isIdempotentWhenConfiguredAccountsAlreadyMatch() {
        Map<String, String> properties = propertiesForAllProfiles();
        Map<String, Usuario> existing = new HashMap<>();
        existing.put("admin@belojardim.ifpe.edu.br", new Usuario(
                "Admin", "admin@belojardim.ifpe.edu.br", "hash", UsuarioRole.ADMIN, true));
        Usuario olericultura = new Usuario(
                "Professor Olericultura", "professor.olericultura@belojardim.ifpe.edu.br",
                "hash", UsuarioRole.PROFESSOR, true);
        olericultura.alterarUep("olericultura");
        existing.put(olericultura.getUsername(), olericultura);
        Usuario fruticultura = new Usuario(
                "Professor Fruticultura", "professor.fruticultura@belojardim.ifpe.edu.br",
                "hash", UsuarioRole.PROFESSOR, true);
        fruticultura.alterarUep("fruticultura");
        existing.put(fruticultura.getUsername(), fruticultura);
        existing.put("aluno@discente.ifpe.edu.br", new Usuario(
                "Aluno", "aluno@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO, true));

        when(environment.getProperty(anyString())).thenAnswer(invocation ->
                properties.get(invocation.getArgument(0)));
        when(usuarios.findByEmail(anyString())).thenAnswer(invocation ->
                existing.get(invocation.getArgument(0, String.class)));

        HomologationUserBootstrap bootstrap = new HomologationUserBootstrap(
                environment,
                jdbc,
                usuarios,
                new EmailInstitucionalService(),
                passwordEncoder,
                validator
        );

        bootstrap.run(new DefaultApplicationArguments(new String[0]));

        verify(usuarios, never()).save(any(Usuario.class));
    }

    @Test
    void rejectsPartialCredentialsBeforeCreatingAnyAccount() {
        when(environment.getProperty("LOCAL_ADMIN_EMAIL"))
                .thenReturn("admin@belojardim.ifpe.edu.br");
        when(environment.getProperty("LOCAL_ADMIN_PASSWORD")).thenReturn(null);

        HomologationUserBootstrap bootstrap = new HomologationUserBootstrap(
                environment,
                jdbc,
                usuarios,
                new EmailInstitucionalService(),
                passwordEncoder,
                validator
        );

        assertThrows(IllegalStateException.class,
                () -> bootstrap.run(new DefaultApplicationArguments(new String[0])));
        verify(usuarios, never()).save(any(Usuario.class));
    }

    private Map<String, String> propertiesForAllProfiles() {
        return Map.ofEntries(
                Map.entry("LOCAL_ADMIN_NAME", "Admin Homologacao"),
                Map.entry("LOCAL_ADMIN_EMAIL", "admin@belojardim.ifpe.edu.br"),
                Map.entry("LOCAL_ADMIN_PASSWORD", "Admin-123!"),
                Map.entry("LOCAL_PROFESSOR_OLERICULTURA_NAME", "Professor Olericultura"),
                Map.entry("LOCAL_PROFESSOR_OLERICULTURA_EMAIL", "professor.olericultura@belojardim.ifpe.edu.br"),
                Map.entry("LOCAL_PROFESSOR_OLERICULTURA_PASSWORD", "Olericultura-123!"),
                Map.entry("LOCAL_PROFESSOR_FRUTICULTURA_NAME", "Professor Fruticultura"),
                Map.entry("LOCAL_PROFESSOR_FRUTICULTURA_EMAIL", "professor.fruticultura@belojardim.ifpe.edu.br"),
                Map.entry("LOCAL_PROFESSOR_FRUTICULTURA_PASSWORD", "Fruticultura-123!"),
                Map.entry("LOCAL_ALUNO_NAME", "Aluno Homologacao"),
                Map.entry("LOCAL_ALUNO_EMAIL", "aluno@discente.ifpe.edu.br"),
                Map.entry("LOCAL_ALUNO_PASSWORD", "Aluno-123!")
        );
    }
}
