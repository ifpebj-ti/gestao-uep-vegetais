package com.gestao.uep.controllers;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.ConfirmacaoEmailDTO;
import com.gestao.uep.domain.usuario.dto.GoogleLoginDTO;
import com.gestao.uep.domain.usuario.dto.LoginDTO;
import com.gestao.uep.domain.usuario.dto.LoginResponseDTO;
import com.gestao.uep.domain.usuario.dto.MfaChallengeDTO;
import com.gestao.uep.domain.usuario.dto.MfaCodeDTO;
import com.gestao.uep.domain.usuario.dto.MfaRecoveryCodesDTO;
import com.gestao.uep.domain.usuario.dto.MfaSetupDTO;
import com.gestao.uep.domain.usuario.dto.MfaVerifyLoginDTO;
import com.gestao.uep.domain.usuario.dto.RespostaAutenticacaoDTO;
import com.gestao.uep.domain.usuario.dto.ReenvioConfirmacaoDTO;
import com.gestao.uep.domain.usuario.dto.RegistroDTO;
import com.gestao.uep.domain.usuario.dto.UsuarioPerfilDTO;
import com.gestao.uep.services.AuditoriaService;
import com.gestao.uep.services.EmailInstitucionalService;
import com.gestao.uep.services.EmailService;
import com.gestao.uep.services.EmailVerificationTokenService;
import com.gestao.uep.services.GoogleAuthenticationException;
import com.gestao.uep.services.GoogleIdentity;
import com.gestao.uep.services.GoogleIdentityService;
import com.gestao.uep.services.MfaService;
import com.gestao.uep.services.TokenService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.MailException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Controller REST para autenticacao e verificacao de usuarios.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String RESPOSTA_REENVIO =
            "Se a conta puder receber confirmacao, um novo e-mail sera enviado.";
    private static final String RESPOSTA_CADASTRO_PUBLICO =
            "Use o login institucional com Google para acessar o sistema.";
    private static final String RESPOSTA_LOGIN_GOOGLE =
            "Nao foi possivel autenticar com esta conta institucional.";

    private final AuthenticationManager authenticationManager;
    private final UsuarioRepository usuarioRepository;
    private final TokenService tokenService;
    private final PasswordEncoder passwordEncoder;
    private final EmailInstitucionalService emailInstitucionalService;
    private final EmailVerificationTokenService verificationTokenService;
    private final EmailService emailService;
    private final GoogleIdentityService googleIdentityService;
    private final AuditoriaService auditoria;
    private final TransactionOperations transacoes;
    private final MfaService mfaService;

    @Autowired
    public AuthController(
            AuthenticationManager authenticationManager,
            UsuarioRepository usuarioRepository,
            TokenService tokenService,
            PasswordEncoder passwordEncoder,
            EmailInstitucionalService emailInstitucionalService,
            EmailVerificationTokenService verificationTokenService,
            EmailService emailService,
            GoogleIdentityService googleIdentityService,
            AuditoriaService auditoria,
            TransactionOperations transacoes,
            MfaService mfaService
    ) {
        this.authenticationManager = authenticationManager;
        this.usuarioRepository = usuarioRepository;
        this.tokenService = tokenService;
        this.passwordEncoder = passwordEncoder;
        this.emailInstitucionalService = emailInstitucionalService;
        this.verificationTokenService = verificationTokenService;
        this.emailService = emailService;
        this.googleIdentityService = googleIdentityService;
        this.auditoria = auditoria;
        this.transacoes = transacoes;
        this.mfaService = mfaService;
    }

    public AuthController(
            AuthenticationManager authenticationManager,
            UsuarioRepository usuarioRepository,
            TokenService tokenService,
            PasswordEncoder passwordEncoder,
            EmailInstitucionalService emailInstitucionalService,
            EmailVerificationTokenService verificationTokenService,
            EmailService emailService,
            GoogleIdentityService googleIdentityService,
            AuditoriaService auditoria,
            TransactionOperations transacoes
    ) {
        this(authenticationManager, usuarioRepository, tokenService, passwordEncoder,
                emailInstitucionalService, verificationTokenService, emailService,
                googleIdentityService, auditoria, transacoes, null);
    }

    public AuthController(
            AuthenticationManager authenticationManager,
            UsuarioRepository usuarioRepository,
            TokenService tokenService,
            PasswordEncoder passwordEncoder,
            EmailInstitucionalService emailInstitucionalService,
            EmailVerificationTokenService verificationTokenService,
            EmailService emailService,
            GoogleIdentityService googleIdentityService
    ) {
        this(authenticationManager, usuarioRepository, tokenService, passwordEncoder,
                emailInstitucionalService, verificationTokenService, emailService,
                googleIdentityService, null, TransactionOperations.withoutTransaction(), null);
    }

    @GetMapping("/csrf")
    public ResponseEntity<Map<String, String>> csrf(CsrfToken token) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("headerName", token.getHeaderName(), "token", token.getToken()));
    }

    @PostMapping("/login")
    public ResponseEntity<? extends RespostaAutenticacaoDTO> login(@RequestBody @Valid LoginDTO dados) {
        if (dados.senha().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("A senha deve ter no máximo 72 bytes em UTF-8");
        }
        var usernamePassword = new UsernamePasswordAuthenticationToken(
                emailInstitucionalService.normalizar(dados.email()), dados.senha()
        );

        var auth = authenticationManager.authenticate(usernamePassword);
        var usuario = (Usuario) auth.getPrincipal();

        return respostaAposAutenticacao(usuario);
    }

    @PostMapping("/login/google")
    @Transactional
    public ResponseEntity<?> loginComGoogle(@RequestBody @Valid GoogleLoginDTO dados) {
        final GoogleIdentity identidade;
        try {
            identidade = googleIdentityService.validar(dados.credential());
        } catch (GoogleAuthenticationException exception) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiErrorResponse.of("CREDENCIAIS_INVALIDAS",
                            "Não foi possível autenticar com credenciais Google"));
        }

        String email = emailInstitucionalService.normalizar(identidade.email());
        var papel = emailInstitucionalService.identificarPapel(email);
        if (papel.isEmpty()
                || !emailInstitucionalService.dominioHospedadoCorresponde(
                        email,
                        identidade.dominioHospedado()
                )) {
            return ResponseEntity.unprocessableEntity()
                    .body(ApiErrorResponse.of("REGRA_NEGOCIO",
                            "Use uma conta Google institucional de aluno ou professor"));
        }

        Usuario usuario = usuarioRepository.findByGoogleSubject(identidade.subject());
        if (usuario == null) {
            usuario = usuarioRepository.findByEmailForUpdate(email);
        }

        if (usuario == null) {
            if (papel.get() != UsuarioRole.ALUNO) {
                return respostaLoginGoogleNegada();
            }
            usuario = new Usuario(
                    identidade.nome().trim(),
                    email,
                    passwordEncoder.encode(UUID.randomUUID().toString()),
                    papel.get(),
                    true
            );
            usuario.vincularContaGoogle(identidade.subject());
            usuarioRepository.save(usuario);
            Map<String, Object> depois = estadoDaConta(usuario);
            depois.put("vinculoGoogle", true);
            auditarConta(usuario, usuario, "conta.google.criada", null, depois);
        } else {
            if (!usuario.isAtivo() || usuario.isConfirmacaoNovoEmailPendente()) {
                return respostaLoginGoogleNegada();
            }
            if (usuario.getGoogleSubject() != null
                    && !usuario.getGoogleSubject().equals(identidade.subject())) {
                return respostaLoginGoogleNegada();
            }
            if (usuario.getGoogleSubject() == null) {
                usuario.vincularContaGoogle(identidade.subject());
                auditarConta(usuario, usuario, "conta.google.vinculada",
                        Map.of("vinculoGoogle", false), Map.of("vinculoGoogle", true));
            }
            if (!usuario.isEmailVerificado()) {
                usuario.confirmarEmail();
                auditarConta(usuario, usuario, "conta.google.confirmada",
                        Map.of("verificado", false), Map.of("verificado", true));
            }
        }

        return respostaAposAutenticacao(usuario);
    }

    @PostMapping("/mfa/verify-login")
    public ResponseEntity<?> verificarSegundoFatorNoLogin(@RequestBody @Valid MfaVerifyLoginDTO dados) {
        if (mfaService == null) {
            return respostaCodigoMfaInvalido();
        }
        Usuario usuario = mfaService.verificarDesafio(dados.challengeToken(), dados.code());
        if (usuario == null) {
            return respostaCodigoMfaInvalido();
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(respostaLogin(usuario, tokenService.gerarToken(usuario)));
    }

    @GetMapping("/mfa/status")
    public ResponseEntity<?> statusMfa(@AuthenticationPrincipal Usuario usuario) {
        if (usuario == null) {
            return respostaUsuarioNaoAutenticado();
        }
        if (mfaService == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("erro", "MFA nao foi configurado no servidor"));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(mfaService.status(usuario.getId()));
    }

    @PostMapping("/mfa/setup")
    public ResponseEntity<?> iniciarConfiguracaoMfa(@AuthenticationPrincipal Usuario usuario) {
        if (usuario == null) {
            return respostaUsuarioNaoAutenticado();
        }
        if (mfaService == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("erro", "MFA nao foi configurado no servidor"));
        }
        try {
            MfaSetupDTO setup = mfaService.iniciarConfiguracao(usuario.getId());
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(setup);
        } catch (IllegalStateException exception) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("erro", exception.getMessage()));
        }
    }

    @PostMapping("/mfa/enable")
    public ResponseEntity<?> ativarMfa(
            @AuthenticationPrincipal Usuario usuario,
            @RequestBody @Valid MfaCodeDTO dados
    ) {
        if (usuario == null) {
            return respostaUsuarioNaoAutenticado();
        }
        if (mfaService == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("erro", "MFA nao foi configurado no servidor"));
        }
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(new MfaRecoveryCodesDTO(mfaService.ativar(usuario.getId(), dados.code())));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("erro", exception.getMessage()));
        } catch (IllegalStateException exception) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("erro", exception.getMessage()));
        }
    }

    @PostMapping("/mfa/disable")
    public ResponseEntity<?> desativarMfa(
            @AuthenticationPrincipal Usuario usuario,
            @RequestBody @Valid MfaCodeDTO dados
    ) {
        if (usuario == null) {
            return respostaUsuarioNaoAutenticado();
        }
        if (mfaService == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("erro", "MFA nao foi configurado no servidor"));
        }
        try {
            mfaService.desativar(usuario.getId(), dados.code());
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(Map.of("message", "Autenticacao em dois fatores desativada"));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("erro", exception.getMessage()));
        } catch (IllegalStateException exception) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("erro", exception.getMessage()));
        }
    }

    @PostMapping("/registrar")
    public ResponseEntity<?> registrar(@RequestBody @Valid RegistroDTO dados) {
        return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_CADASTRO_PUBLICO));
    }

    @GetMapping("/confirmar-email")
    public ResponseEntity<?> confirmarEmailLegado(@RequestParam(required = false) String token) {
        verificationTokenService.confirmarLegado(token);
        return ResponseEntity.ok(Map.of("message", "E-mail confirmado com sucesso"));
    }

    @PostMapping("/confirmar-email")
    public ResponseEntity<?> confirmarEmail(@RequestBody @Valid ConfirmacaoEmailDTO dados) {
        verificationTokenService.confirmar(dados.token());
        return ResponseEntity.ok(Map.of("message", "E-mail confirmado com sucesso"));
    }

    @PostMapping("/reenviar-confirmacao")
    public ResponseEntity<?> reenviarConfirmacao(
            @RequestBody @Valid ReenvioConfirmacaoDTO dados, @AuthenticationPrincipal Usuario ator
    ) {
        String email = emailInstitucionalService.normalizar(dados.email());
        boolean dominioDeCadastroPublico = emailInstitucionalService.identificarPapel(email).isPresent();
        if (!dominioDeCadastroPublico && !emailInstitucionalService.aceitaEmailDocenteAdministrativo(email)) {
            return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
        }
        Usuario usuario = usuarioRepository.findByEmail(email);
        if (usuario == null || usuario.isEmailVerificado()) {
            return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
        }
        if (!dominioDeCadastroPublico
                && (usuario.getRole() != UsuarioRole.PROFESSOR || !usuario.isConfirmacaoNovoEmailPendente())) {
            return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
        }

        try {
            String token = verificationTokenService.reenviar(usuario, ator);
            emailService.enviarConfirmacao(email, token);
        } catch (IllegalStateException | MailException exception) {
            return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
        }

        return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@AuthenticationPrincipal Usuario usuario) {
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                    .body(ApiErrorResponse.of("AUTENTICACAO_NECESSARIA", "Autenticação necessária"));
        }
        return ResponseEntity.ok(UsuarioPerfilDTO.from(usuario));
    }

    @PostMapping("/logout")
    @Transactional
    public ResponseEntity<?> logout(@AuthenticationPrincipal Usuario usuario) {
        Usuario usuarioPersistido = usuario == null ? null : usuarioRepository.findByIdForUpdate(usuario.getId());
        if (usuarioPersistido == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                    .body(ApiErrorResponse.of("AUTENTICACAO_NECESSARIA", "Autenticação necessária"));
        }
        long versaoAnterior = usuarioPersistido.getVersaoSessao();
        usuarioPersistido.revogarSessao();
        auditarConta(usuario, usuarioPersistido, "conta.sessao.revogada",
                Map.of("versaoSessao", versaoAnterior),
                Map.of("versaoSessao", usuarioPersistido.getVersaoSessao()));
        return ResponseEntity.ok(Map.of("message", "Sessao encerrada com sucesso"));
    }

    private void auditarConta(Usuario ator, Usuario recurso, String acao,
                             Map<String, Object> antes, Map<String, Object> depois) {
        if (auditoria == null || recurso == null || recurso.getId() == null) {
            return;
        }
        auditoria.registrar(ator, acao, "conta", recurso.getId().toString(), antes, depois, "SUCESSO");
    }

    private ResponseEntity<ApiErrorResponse> respostaLoginGoogleNegada() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(ApiErrorResponse.of("CREDENCIAIS_INVALIDAS", RESPOSTA_LOGIN_GOOGLE));
    }

    private static Map<String, Object> estadoDaConta(Usuario usuario) {
        Map<String, Object> estado = new LinkedHashMap<>();
        estado.put("papel", usuario.getRole().name());
        if (usuario.getUep() != null) {
            estado.put("uep", usuario.getUep());
        }
        estado.put("ativo", usuario.isAtivo());
        estado.put("verificado", usuario.isEmailVerificado());
        estado.put("confirmacaoPendente", !usuario.isEmailVerificado());
        return estado;
    }

    private ResponseEntity<LoginResponseDTO> respostaLogin(Usuario usuario, String token) {
        return ResponseEntity.ok(
                new LoginResponseDTO(token, usuario.getNome(), usuario.getEmail(), usuario.getRole(), usuario.getUep())
        );
    }

    private ResponseEntity<? extends RespostaAutenticacaoDTO> respostaAposAutenticacao(Usuario usuario) {
        if (usuario.isMfaEnabled()) {
            if (mfaService == null) {
                throw new IllegalStateException("MFA nao foi configurado no servidor");
            }
            MfaChallengeDTO desafio = mfaService.criarDesafio(usuario);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(desafio);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(respostaLogin(usuario, tokenService.gerarToken(usuario)).getBody());
    }

    private ResponseEntity<Map<String, String>> respostaCodigoMfaInvalido() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .cacheControl(CacheControl.noStore())
                .body(Map.of("codigo", "MFA_CODIGO_INVALIDO", "erro", "Codigo invalido ou desafio expirado"));
    }

    private ResponseEntity<Map<String, String>> respostaUsuarioNaoAutenticado() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                .body(Map.of("erro", "Usuario nao autenticado"));
    }
}
