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

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
    void provisionsOnlyConfiguredInstitutionalUsers() {
        when(environment.getProperty("LOCAL_PROFESSOR_EMAIL"))
                .thenReturn(" professor@belojardim.ifpe.edu.br ");
        when(environment.getProperty("LOCAL_PROFESSOR_PASSWORD")).thenReturn("Professor-123!");
        when(environment.getProperty("LOCAL_PROFESSOR_NAME")).thenReturn("Professor local");
        when(environment.getProperty("LOCAL_ALUNO_EMAIL")).thenReturn(null);
        when(environment.getProperty("LOCAL_ALUNO_PASSWORD")).thenReturn(null);
        when(validator.validate(any())).thenReturn(Set.of());
        when(passwordEncoder.encode(anyString())).thenReturn("encoded-password");
        when(usuarios.findByEmail("professor@belojardim.ifpe.edu.br")).thenReturn(null);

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
        verify(usuarios).save(captor.capture());
        Usuario created = captor.getValue();
        assertEquals("Professor local", created.getNome());
        assertEquals("professor@belojardim.ifpe.edu.br", created.getUsername());
        assertEquals(UsuarioRole.PROFESSOR, created.getRole());
        assertTrue(created.isEnabled());
        verify(passwordEncoder).encode("Professor-123!");
    }

    @Test
    void doesNotCreateAccountsWhenCredentialsAreNotConfigured() {
        when(environment.getProperty(anyString())).thenReturn(null);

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
        verifyNoInteractions(passwordEncoder, validator);
    }

    private static void verifyNoInteractions(Object... mocks) {
        org.mockito.Mockito.verifyNoInteractions(mocks);
    }
}
