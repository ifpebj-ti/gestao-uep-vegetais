package com.gestao.uep.controllers;

import com.gestao.uep.domain.usuario.Usuario;
import java.util.UUID;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.LoginDTO;
import com.gestao.uep.domain.usuario.dto.GoogleLoginDTO;
import com.gestao.uep.domain.usuario.dto.RegistroDTO;
import com.gestao.uep.domain.usuario.dto.ReenvioConfirmacaoDTO;
import com.gestao.uep.services.AuditoriaService;
import com.gestao.uep.services.EmailInstitucionalService;
import com.gestao.uep.services.EmailService;
import com.gestao.uep.services.EmailVerificationTokenService;
import com.gestao.uep.services.GoogleAuthenticationException;
import com.gestao.uep.services.GoogleIdentity;
import com.gestao.uep.services.GoogleIdentityService;
import com.gestao.uep.services.TokenService;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.MailSendException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthControllerTest {

    @Mock
    private AuthenticationManager authenticationManager;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private TokenService tokenService;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private EmailInstitucionalService emailInstitucionalService;

    @Mock
    private EmailVerificationTokenService verificationTokenService;

    @Mock
    private EmailService emailService;

    @Mock
    private GoogleIdentityService googleIdentityService;

    @Mock
    private AuditoriaService auditoria;

    private AuthController controller;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        controller = new AuthController(
                authenticationManager,
                usuarioRepository,
                tokenService,
                passwordEncoder,
                emailInstitucionalService,
                verificationTokenService,
                emailService,
                googleIdentityService,
                auditoria,
                TransactionOperations.withoutTransaction()
        );

        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setValidator(validator)
                .build();
    }

    @Test
    void deveAutenticarUsuarioERetornarTokenEPapel() {
        Usuario usuario = usuarioComum();
        Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(
                usuario,
                null,
                usuario.getAuthorities()
        );
        when(authenticationManager.authenticate(any())).thenReturn(authentication);
        when(tokenService.gerarToken(usuario)).thenReturn("jwt-de-teste");

        var response = controller.login(new LoginDTO(usuario.getEmail(), "senha"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().token()).isEqualTo("jwt-de-teste");
        assertThat(response.getBody().role()).isEqualTo(UsuarioRole.USUARIO);
        verifyNoInteractions(auditoria);
    }

    @Test
    void deveRejeitarCredenciaisInvalidas() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("Credenciais invalidas"));

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                        controller.login(new LoginDTO("maria@discente.ifpe.edu.br", "senha-incorreta")))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void deveNormalizarEmailAntesDeAutenticar() {
        Usuario usuario = usuarioComum();
        Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(
                usuario,
                null,
                usuario.getAuthorities()
        );
        when(emailInstitucionalService.normalizar(" MARIA@DISCENTE.IFPE.EDU.BR "))
                .thenReturn("maria@discente.ifpe.edu.br");
        when(authenticationManager.authenticate(any())).thenReturn(authentication);
        when(tokenService.gerarToken(usuario)).thenReturn("jwt-de-teste");

        controller.login(new LoginDTO(" MARIA@DISCENTE.IFPE.EDU.BR ", "senha"));

        ArgumentCaptor<Authentication> captor = ArgumentCaptor.forClass(Authentication.class);
        verify(authenticationManager).authenticate(captor.capture());
        assertThat(captor.getValue().getPrincipal()).isEqualTo("maria@discente.ifpe.edu.br");
    }

    @Test
    void deveRetornarRespostaJsonNoLoginHttp() throws Exception {
        Usuario usuario = usuarioComum();
        Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(
                usuario,
                null,
                usuario.getAuthorities()
        );
        when(authenticationManager.authenticate(any())).thenReturn(authentication);
        when(tokenService.gerarToken(usuario)).thenReturn("jwt-de-teste");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"maria@discente.ifpe.edu.br\",\"senha\":\"senha\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("jwt-de-teste"))
                .andExpect(jsonPath("$.role").value("USUARIO"));
    }

    @Test
    void deveRetornar400QuandoLoginRecebeDadosInvalidos() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"email-invalido\",\"senha\":\"\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(authenticationManager);
    }

    @Test
    void deveCriarAutomaticamenteUsuarioInstitucionalNoLoginGoogle() {
        String email = "ana@discente.ifpe.edu.br";
        when(googleIdentityService.validar("credencial-valida"))
                .thenReturn(new GoogleIdentity(
                        "google-sub-ana",
                        email,
                        "Ana Beatriz",
                        "discente.ifpe.edu.br"
                ));
        when(emailInstitucionalService.normalizar(email)).thenReturn(email);
        when(emailInstitucionalService.identificarPapel(email))
                .thenReturn(java.util.Optional.of(UsuarioRole.ALUNO));
        when(emailInstitucionalService.dominioHospedadoCorresponde(
                email,
                "discente.ifpe.edu.br"
        )).thenReturn(true);
        when(usuarioRepository.findByGoogleSubject("google-sub-ana")).thenReturn(null);
        when(passwordEncoder.encode(any())).thenReturn("senha-aleatoria-hash");
        when(tokenService.gerarToken(any(Usuario.class))).thenReturn("jwt-google");
        atribuirIdAoSalvarUsuario();

        var response = controller.loginComGoogle(new GoogleLoginDTO("credencial-valida"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isInstanceOf(com.gestao.uep.domain.usuario.dto.LoginResponseDTO.class);

        ArgumentCaptor<Usuario> captor = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarioRepository).save(captor.capture());
        assertThat(captor.getValue().getEmail()).isEqualTo(email);
        assertThat(captor.getValue().getNome()).isEqualTo("Ana Beatriz");
        assertThat(captor.getValue().getRole()).isEqualTo(UsuarioRole.ALUNO);
        assertThat(captor.getValue().getGoogleSubject()).isEqualTo("google-sub-ana");
        assertThat(captor.getValue().isEnabled()).isTrue();
        Usuario criado = captor.getValue();
        verify(auditoria).registrar(criado, "conta.google.criada", "conta", criado.getId().toString(),
                null, Map.of("papel", "ALUNO", "ativo", true, "verificado", true,
                        "confirmacaoPendente", false, "vinculoGoogle", true), "SUCESSO");
    }

    @Test
    void auditaSomenteOVinculoEAConfirmacaoDoPrimeiroLoginGoogle() {
        Usuario usuario = new Usuario(UUID.randomUUID(), "Ana", "ana@discente.ifpe.edu.br",
                "senha-aleatoria-hash", null, UsuarioRole.ALUNO, false);
        mockIdentidadeGoogle(usuario);
        when(usuarioRepository.findByEmailForUpdate(usuario.getEmail())).thenReturn(usuario);

        assertThat(controller.loginComGoogle(new GoogleLoginDTO("credencial-valida")).getStatusCode())
                .isEqualTo(HttpStatus.OK);

        verify(auditoria).registrar(usuario, "conta.google.vinculada", "conta", usuario.getId().toString(),
                Map.of("vinculoGoogle", false), Map.of("vinculoGoogle", true), "SUCESSO");
        verify(auditoria).registrar(usuario, "conta.google.confirmada", "conta", usuario.getId().toString(),
                Map.of("verificado", false), Map.of("verificado", true), "SUCESSO");
        org.mockito.Mockito.verifyNoMoreInteractions(auditoria);
    }

    @Test
    void naoAuditaLoginGoogleSemAlteracao() {
        Usuario usuario = usuarioComum();
        usuario.vincularContaGoogle("google-sub-ana");
        mockIdentidadeGoogle(usuario);
        when(usuarioRepository.findByGoogleSubject("google-sub-ana")).thenReturn(usuario);

        assertThat(controller.loginComGoogle(new GoogleLoginDTO("credencial-valida")).getStatusCode())
                .isEqualTo(HttpStatus.OK);

        verifyNoInteractions(auditoria);
    }

    @Test
    void deveRecusarLoginGoogleComContaPessoal() {
        String email = "ana@gmail.com";
        when(googleIdentityService.validar("credencial-pessoal"))
                .thenReturn(new GoogleIdentity("google-sub-pessoal", email, "Ana", "gmail.com"));
        when(emailInstitucionalService.normalizar(email)).thenReturn(email);
        when(emailInstitucionalService.identificarPapel(email))
                .thenReturn(java.util.Optional.empty());

        var response = controller.loginComGoogle(new GoogleLoginDTO("credencial-pessoal"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        verifyNoInteractions(usuarioRepository, passwordEncoder, tokenService, auditoria);
    }

    @Test
    void deveRetornarNaoAutorizadoQuandoTokenGoogleForInvalido() {
        when(googleIdentityService.validar("credencial-invalida"))
                .thenThrow(new GoogleAuthenticationException("ID token Google invalido"));

        var response = controller.loginComGoogle(new GoogleLoginDTO("credencial-invalida"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        verifyNoInteractions(usuarioRepository, passwordEncoder, tokenService, auditoria);
    }

    @Test
    void deveRetornar400QuandoCadastroRecebeDadosInvalidos() throws Exception {
        mockMvc.perform(post("/api/auth/registrar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\":\"\",\"email\":\"email-invalido\",\"senha\":\"123\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(usuarioRepository, passwordEncoder);
    }

    @Test
    void deveCadastrarAlunoComSenhaCriptografadaEEnviarConfirmacao() {
        RegistroDTO dados = new RegistroDTO(
                "Maria",
                " Maria@DISCENTE.IFPE.EDU.BR ",
                "senha-segura"
        );
        when(emailInstitucionalService.normalizar(dados.email()))
                .thenReturn("maria@discente.ifpe.edu.br");
        when(emailInstitucionalService.identificarPapel("maria@discente.ifpe.edu.br"))
                .thenReturn(java.util.Optional.of(UsuarioRole.ALUNO));
        when(usuarioRepository.findByEmail("maria@discente.ifpe.edu.br")).thenReturn(null);
        when(passwordEncoder.encode(dados.senha())).thenReturn("hash-da-senha");
        when(verificationTokenService.emitir(any(Usuario.class))).thenReturn("token-bruto");
        atribuirIdAoSalvarUsuario();

        var response = controller.registrar(dados);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ArgumentCaptor<Usuario> captor = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarioRepository).save(captor.capture());
        assertThat(captor.getValue().getNome()).isEqualTo("Maria");
        assertThat(captor.getValue().getEmail()).isEqualTo("maria@discente.ifpe.edu.br");
        assertThat(captor.getValue().getPassword()).isEqualTo("hash-da-senha");
        assertThat(captor.getValue().getRole()).isEqualTo(UsuarioRole.ALUNO);
        assertThat(captor.getValue().isEnabled()).isFalse();
        verify(emailService).enviarConfirmacao("maria@discente.ifpe.edu.br", "token-bruto");
        verify(auditoria).registrar(null, "conta.registrada", "conta", captor.getValue().getId().toString(),
                null, Map.of("papel", "ALUNO", "ativo", true, "verificado", false, "confirmacaoPendente", true),
                "SUCESSO");
    }

    @Test
    void deveRecusarCadastroComDominioNaoInstitucional() {
        RegistroDTO dados = new RegistroDTO("Maria", "maria@gmail.com", "senha-segura");
        when(emailInstitucionalService.normalizar(dados.email())).thenReturn(dados.email());
        when(emailInstitucionalService.identificarPapel(dados.email()))
                .thenReturn(java.util.Optional.empty());

        var response = controller.registrar(dados);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        verifyNoInteractions(usuarioRepository, passwordEncoder, emailService, auditoria);
    }

    @Test
    void deveRecusarCadastroComEmailDuplicado() {
        RegistroDTO dados = new RegistroDTO(
                "Maria",
                "maria@discente.ifpe.edu.br",
                "senha-segura"
        );
        when(emailInstitucionalService.normalizar(dados.email())).thenReturn(dados.email());
        when(emailInstitucionalService.identificarPapel(dados.email()))
                .thenReturn(java.util.Optional.of(UsuarioRole.ALUNO));
        when(usuarioRepository.findByEmail(dados.email())).thenReturn(usuarioComum());

        var response = controller.registrar(dados);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        verifyNoInteractions(passwordEncoder, emailService, auditoria);
    }

    @Test
    void deveConfirmarEmailComTokenValido() {
        when(verificationTokenService.confirmar("token-valido")).thenReturn(usuarioComum());

        var response = controller.confirmarEmail("token-valido");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        verify(verificationTokenService).confirmar("token-valido");
    }

    @Test
    void deveReenviarConfirmacaoParaContaPendente() {
        Usuario pendente = new Usuario(
                "Maria",
                "maria@discente.ifpe.edu.br",
                "hash",
                UsuarioRole.ALUNO,
                false
        );
        when(emailInstitucionalService.normalizar(pendente.getEmail())).thenReturn(pendente.getEmail());
        when(emailInstitucionalService.identificarPapel(pendente.getEmail()))
                .thenReturn(java.util.Optional.of(UsuarioRole.ALUNO));
        when(usuarioRepository.findByEmail(pendente.getEmail())).thenReturn(pendente);
        Usuario ator = usuarioComum();
        when(verificationTokenService.reenviar(pendente, ator)).thenReturn("novo-token");

        var response = controller.reenviarConfirmacao(
                new ReenvioConfirmacaoDTO(pendente.getEmail()), ator
        );

        assertRespostaGenericaDeReenvio(response);
        verify(emailService).enviarConfirmacao(pendente.getEmail(), "novo-token");
    }

    @Test
    void deveResponderDaMesmaFormaQuandoEnvioDaConfirmacaoFalhar() {
        Usuario pendente = new Usuario(
                "Maria", "maria@discente.ifpe.edu.br", "hash", UsuarioRole.ALUNO, false);
        String email = pendente.getEmail();
        when(emailInstitucionalService.normalizar(email)).thenReturn(email);
        when(emailInstitucionalService.identificarPapel(email)).thenReturn(Optional.of(UsuarioRole.ALUNO));
        when(usuarioRepository.findByEmail(email)).thenReturn(pendente);
        when(verificationTokenService.reenviar(pendente, null)).thenReturn("novo-token");
        doThrow(new MailSendException("SMTP indisponível")).when(emailService).enviarConfirmacao(email, "novo-token");

        var response = controller.reenviarConfirmacao(new ReenvioConfirmacaoDTO(email), null);

        assertRespostaGenericaDeReenvio(response);
        var ordem = org.mockito.Mockito.inOrder(verificationTokenService, emailService);
        ordem.verify(verificationTokenService).reenviar(pendente, null);
        ordem.verify(emailService).enviarConfirmacao(email, "novo-token");
    }

    @Test
    void deveResponderDeFormaGenericaParaEmailNaoCadastrado() {
        when(emailInstitucionalService.normalizar("desconhecido@discente.ifpe.edu.br"))
                .thenReturn("desconhecido@discente.ifpe.edu.br");
        when(emailInstitucionalService.identificarPapel("desconhecido@discente.ifpe.edu.br"))
                .thenReturn(java.util.Optional.of(UsuarioRole.ALUNO));
        when(usuarioRepository.findByEmail("desconhecido@discente.ifpe.edu.br"))
                .thenReturn(null);

        var response = controller.reenviarConfirmacao(
                new ReenvioConfirmacaoDTO("desconhecido@discente.ifpe.edu.br"), null
        );

        assertRespostaGenericaDeReenvio(response);
        verifyNoInteractions(emailService, verificationTokenService, auditoria);
    }

    @Test
    void deveResponderDaMesmaFormaParaContaInelegivel() {
        Usuario usuario = usuarioComum();
        when(emailInstitucionalService.normalizar(usuario.getEmail())).thenReturn(usuario.getEmail());
        when(emailInstitucionalService.identificarPapel(usuario.getEmail()))
                .thenReturn(Optional.of(UsuarioRole.ALUNO));
        when(usuarioRepository.findByEmail(usuario.getEmail())).thenReturn(usuario);

        var response = controller.reenviarConfirmacao(new ReenvioConfirmacaoDTO(usuario.getEmail()), null);

        assertRespostaGenericaDeReenvio(response);
        verifyNoInteractions(emailService, verificationTokenService, auditoria);
    }

    @Test
    void deveValidarCamposObrigatoriosDosDtos() {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

        assertThat(validator.validate(new LoginDTO("", ""))).isNotEmpty();
        assertThat(validator.validate(new LoginDTO("ana@discente.ifpe.edu.br", "x".repeat(73))))
                .isNotEmpty();
        assertThat(validator.validate(new RegistroDTO("", "email-invalido", "123")))
                .isNotEmpty();
    }

    @Test
    void cadastroRejeitaSenhaAcimaDoLimiteDeBytesDoBcrypt() {
        String senhaComCaracteresMultibyte = "😀".repeat(19);

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> controller.registrar(
                        new RegistroDTO("Ana", "ana@discente.ifpe.edu.br", senhaComCaracteresMultibyte)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("72 bytes");
        org.mockito.Mockito.verifyNoInteractions(usuarioRepository, emailInstitucionalService,
                verificationTokenService, emailService);
    }

    @Test
    void deveRetornarPerfilAutoritativoDoUsuarioAutenticadoEmMe() {
        Usuario usuario = usuarioComum();
        usuario.alterarUep("olericultura");

        var response = controller.me(usuario);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isInstanceOf(com.gestao.uep.domain.usuario.dto.UsuarioPerfilDTO.class);
        var perfil = (com.gestao.uep.domain.usuario.dto.UsuarioPerfilDTO) response.getBody();
        assertThat(perfil.id()).isEqualTo(usuario.getId());
        assertThat(perfil.nome()).isEqualTo("Maria");
        assertThat(perfil.email()).isEqualTo("maria@discente.ifpe.edu.br");
        assertThat(perfil.role()).isEqualTo(UsuarioRole.USUARIO);
        assertThat(perfil.uep()).isEqualTo("olericultura");
    }

    @Test
    void deveRetornar401EmMeQuandoUsuarioNaoAutenticado() {
        var response = controller.me(null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getHeaders().getFirst(HttpHeaders.WWW_AUTHENTICATE)).isEqualTo("Bearer");
    }

    @Test
    void deveRevogarSessaoESalvarNoLogout() {
        Usuario usuario = usuarioComum();
        long versaoInicial = usuario.getVersaoSessao();
        when(usuarioRepository.findByIdForUpdate(usuario.getId())).thenReturn(usuario);

        var response = controller.logout(usuario);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("message", "Sessao encerrada com sucesso");
        assertThat(usuario.getVersaoSessao()).isEqualTo(versaoInicial + 1);
        verify(auditoria).registrar(usuario, "conta.sessao.revogada", "conta", usuario.getId().toString(),
                Map.of("versaoSessao", versaoInicial), Map.of("versaoSessao", versaoInicial + 1), "SUCESSO");
    }

    @Test
    void deveRetornar401EmLogoutQuandoUsuarioNaoAutenticado() {
        var response = controller.logout(null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getHeaders().getFirst(HttpHeaders.WWW_AUTHENTICATE)).isEqualTo("Bearer");
        verifyNoInteractions(auditoria);
    }

    private void atribuirIdAoSalvarUsuario() {
        when(usuarioRepository.save(any(Usuario.class))).thenAnswer(invocacao -> {
            Usuario usuario = invocacao.getArgument(0);
            ReflectionTestUtils.setField(usuario, "id", UUID.randomUUID());
            return usuario;
        });
    }

    private static void assertRespostaGenericaDeReenvio(ResponseEntity<?> response) {
        assertThat(response).isEqualTo(ResponseEntity.accepted().body(Map.of(
                "message", "Se a conta puder receber confirmacao, um novo e-mail sera enviado.")));
    }

    private void mockIdentidadeGoogle(Usuario usuario) {
        when(googleIdentityService.validar("credencial-valida")).thenReturn(new GoogleIdentity(
                "google-sub-ana", usuario.getEmail(), "Ana Beatriz", "discente.ifpe.edu.br"));
        when(emailInstitucionalService.normalizar(usuario.getEmail())).thenReturn(usuario.getEmail());
        when(emailInstitucionalService.identificarPapel(usuario.getEmail())).thenReturn(Optional.of(UsuarioRole.ALUNO));
        when(emailInstitucionalService.dominioHospedadoCorresponde(usuario.getEmail(), "discente.ifpe.edu.br"))
                .thenReturn(true);
    }

    private Usuario usuarioComum() {
        Usuario usuario = new Usuario(
                "Maria",
                "maria@discente.ifpe.edu.br",
                "hash",
                UsuarioRole.USUARIO
        );
        org.springframework.test.util.ReflectionTestUtils.setField(usuario, "id", UUID.randomUUID());
        return usuario;
    }
}
