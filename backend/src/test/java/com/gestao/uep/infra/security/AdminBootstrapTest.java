package com.gestao.uep.infra.security;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.LoginDTO;
import com.gestao.uep.services.AuditoriaService;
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
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminBootstrapTest {

    @Mock private Environment environment;
    @Mock private JdbcTemplate jdbc;
    @Mock private UsuarioRepository usuarios;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private Validator validator;
    @Mock private AuditoriaService auditoria;

    @Test
    void exigeTrocaDeSenhaERegistraAuditoriaParaCriarAdministradorInicial() {
        when(environment.getProperty("ADMIN_BOOTSTRAP_EMAIL")).thenReturn("admin@belojardim.ifpe.edu.br");
        when(environment.getProperty("ADMIN_BOOTSTRAP_PASSWORD")).thenReturn("Senha-inicial-123!");
        when(environment.getProperty("ADMIN_BOOTSTRAP_REQUIRE_PASSWORD_CHANGE")).thenReturn("true");
        when(usuarios.existsByRoleAndAtivoTrueAndEmailVerificadoTrue(UsuarioRole.ADMIN)).thenReturn(false);
        when(usuarios.findByEmail("admin@belojardim.ifpe.edu.br")).thenReturn(null);
        when(validator.validate(any(LoginDTO.class))).thenReturn(Set.of());
        when(passwordEncoder.encode("Senha-inicial-123!")).thenReturn("hash-inicial");
        when(usuarios.save(any(Usuario.class))).thenAnswer(invocation -> {
            Usuario admin = invocation.getArgument(0);
            ReflectionTestUtils.setField(admin, "id", UUID.randomUUID());
            return admin;
        });

        bootstrap().run(new DefaultApplicationArguments(new String[0]));

        ArgumentCaptor<Usuario> captor = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarios).save(captor.capture());
        assertThat(captor.getValue().isTrocaSenhaObrigatoria()).isTrue();
        verify(auditoria).registrarSistema(eq("admin.conta.criada"), eq("conta"),
                anyString(), isNull(), eq(Map.of("papel", UsuarioRole.ADMIN, "ativo", true)), eq("SUCESSO"));
    }

    @Test
    void recusaBootstrapSemTrocaObrigatoria() {
        when(environment.getProperty("ADMIN_BOOTSTRAP_EMAIL")).thenReturn("admin@belojardim.ifpe.edu.br");
        when(environment.getProperty("ADMIN_BOOTSTRAP_PASSWORD")).thenReturn("Senha-inicial-123!");
        when(environment.getProperty("ADMIN_BOOTSTRAP_REQUIRE_PASSWORD_CHANGE")).thenReturn("false");

        assertThatThrownBy(() -> bootstrap().run(new DefaultApplicationArguments(new String[0])))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ADMIN_BOOTSTRAP_REQUIRE_PASSWORD_CHANGE=true");
        verify(usuarios, never()).save(any(Usuario.class));
    }

    @Test
    void naoFazNadaSemCredenciaisConfiguradas() {
        when(environment.getProperty(anyString())).thenReturn(null);

        bootstrap().run(new DefaultApplicationArguments(new String[0]));

        verify(usuarios, never()).save(any(Usuario.class));
    }

    private AdminBootstrap bootstrap() {
        return new AdminBootstrap(environment, jdbc, usuarios, new EmailInstitucionalService(),
                passwordEncoder, validator, auditoria);
    }
}
