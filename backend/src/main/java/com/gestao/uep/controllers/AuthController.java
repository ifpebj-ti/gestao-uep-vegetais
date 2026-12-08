package com.gestao.uep.controllers;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.GoogleLoginDTO;
import com.gestao.uep.domain.usuario.dto.LoginDTO;
import com.gestao.uep.domain.usuario.dto.LoginResponseDTO;
import com.gestao.uep.domain.usuario.dto.ReenvioConfirmacaoDTO;
import com.gestao.uep.domain.usuario.dto.TrocaSenhaInicialDTO;
import com.gestao.uep.domain.usuario.dto.RegistroDTO;
import com.gestao.uep.domain.usuario.dto.UsuarioPerfilDTO;
import com.gestao.uep.services.EmailInstitucionalService;
import com.gestao.uep.services.EmailService;
import com.gestao.uep.services.EmailVerificationTokenService;
import com.gestao.uep.services.GoogleAuthenticationException;
import com.gestao.uep.services.GoogleIdentity;
import com.gestao.uep.services.GoogleIdentityService;
import com.gestao.uep.services.TokenService;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Controller REST para autenticacao e verificacao de usuarios.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String RESPOSTA_REENVIO =
            "Se a conta puder receber confirmacao, um novo e-mail sera enviado.";

    private final AuthenticationManager authenticationManager;
    private final UsuarioRepository usuarioRepository;
    private final TokenService tokenService;
    private final PasswordEncoder passwordEncoder;
    private final EmailInstitucionalService emailInstitucionalService;
    private final EmailVerificationTokenService verificationTokenService;
    private final EmailService emailService;
    private final GoogleIdentityService googleIdentityService;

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
        this.authenticationManager = authenticationManager;
        this.usuarioRepository = usuarioRepository;
        this.tokenService = tokenService;
        this.passwordEncoder = passwordEncoder;
        this.emailInstitucionalService = emailInstitucionalService;
        this.verificationTokenService = verificationTokenService;
        this.emailService = emailService;
        this.googleIdentityService = googleIdentityService;
    }

    @GetMapping("/csrf")
    public ResponseEntity<Map<String, String>> csrf(CsrfToken token) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("headerName", token.getHeaderName(), "token", token.getToken()));
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponseDTO> login(@RequestBody @Valid LoginDTO dados) {
        var usernamePassword = new UsernamePasswordAuthenticationToken(
                emailInstitucionalService.normalizar(dados.email()), dados.senha()
        );

        var auth = authenticationManager.authenticate(usernamePassword);
        var usuario = (Usuario) auth.getPrincipal();

        String token = tokenService.gerarToken(usuario);

        return respostaLogin(usuario, token);
    }

    @PostMapping("/login/google")
    @Transactional
    public ResponseEntity<?> loginComGoogle(@RequestBody @Valid GoogleLoginDTO dados) {
        final GoogleIdentity identidade;
        try {
            identidade = googleIdentityService.validar(dados.credential());
        } catch (GoogleAuthenticationException exception) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "codigo", "GOOGLE_TOKEN_INVALIDO",
                            "erro", exception.getMessage()
                    ));
        }

        String email = emailInstitucionalService.normalizar(identidade.email());
        var papel = emailInstitucionalService.identificarPapel(email);
        if (papel.isEmpty()
                || !emailInstitucionalService.dominioHospedadoCorresponde(
                        email,
                        identidade.dominioHospedado()
                )) {
            return ResponseEntity.unprocessableEntity()
                    .body(Map.of("erro", "Use uma conta Google institucional de aluno ou professor"));
        }

        Usuario usuario = usuarioRepository.findByGoogleSubject(identidade.subject());
        if (usuario == null) {
            usuario = usuarioRepository.findByEmailForUpdate(email);
        }

        if (usuario == null) {
            usuario = new Usuario(
                    identidade.nome().trim(),
                    email,
                    passwordEncoder.encode(UUID.randomUUID().toString()),
                    papel.get(),
                    true
            );
            usuario.vincularContaGoogle(identidade.subject());
            usuarioRepository.save(usuario);
        } else {
            if (!usuario.isAtivo() || usuario.isConfirmacaoNovoEmailPendente()) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("erro", "Confirme o e-mail institucional ou aceite o convite antes de entrar"));
            }
            if (usuario.getGoogleSubject() != null
                    && !usuario.getGoogleSubject().equals(identidade.subject())) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("erro", "A conta Google nao corresponde ao usuario cadastrado"));
            }
            if (usuario.getGoogleSubject() == null) {
                usuario.vincularContaGoogle(identidade.subject());
            }
            if (!usuario.isEnabled()) {
                usuario.confirmarEmail();
            }
            usuarioRepository.save(usuario);
        }

        return respostaLogin(usuario, tokenService.gerarToken(usuario));
    }

    @PostMapping("/registrar")
    public ResponseEntity<?> registrar(@RequestBody @Valid RegistroDTO dados) {
        String email = emailInstitucionalService.normalizar(dados.email());
        var papel = emailInstitucionalService.identificarPapel(email);

        if (papel.isEmpty()) {
            return ResponseEntity.unprocessableEntity()
                    .body(Map.of("erro", "Use um e-mail institucional de aluno ou professor"));
        }

        if (usuarioRepository.findByEmail(email) != null) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("erro", "E-mail ja cadastrado"));
        }

        Usuario novoUsuario = new Usuario(
                dados.nome().trim(),
                email,
                passwordEncoder.encode(dados.senha()),
                papel.get(),
                false
        );
        usuarioRepository.save(novoUsuario);

        try {
            String token = verificationTokenService.emitir(novoUsuario, false);
            emailService.enviarConfirmacao(email, token);
        } catch (IllegalStateException | MailException exception) {
            return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("message", "Conta criada. Verifique seu e-mail institucional."));
    }

    @GetMapping("/confirmar-email")
    public ResponseEntity<?> confirmarEmail(@RequestParam String token) {
        try {
            verificationTokenService.confirmar(token);
            return ResponseEntity.ok(Map.of("message", "E-mail confirmado com sucesso"));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest()
                    .body(Map.of("erro", exception.getMessage()));
        }
    }

    @PostMapping("/reenviar-confirmacao")
    public ResponseEntity<?> reenviarConfirmacao(
            @RequestBody @Valid ReenvioConfirmacaoDTO dados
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
            String token = verificationTokenService.emitir(usuario, true);
            emailService.enviarConfirmacao(email, token);
        } catch (IllegalStateException exception) {
            return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
        } catch (MailException exception) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("erro", "Nao foi possivel enviar o e-mail de confirmacao"));
        }

        return ResponseEntity.accepted().body(Map.of("message", RESPOSTA_REENVIO));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@AuthenticationPrincipal Usuario usuario) {
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                    .body(Map.of("erro", "Usuario nao autenticado"));
        }
        return ResponseEntity.ok(UsuarioPerfilDTO.from(usuario));
    }

    @PostMapping("/logout")
    @Transactional
    public ResponseEntity<Map<String, String>> logout(@AuthenticationPrincipal Usuario usuario) {
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                    .body(Map.of("erro", "Usuario nao autenticado"));
        }
        Usuario usuarioPersistido = usuarioRepository.findById(usuario.getId()).orElse(usuario);
        usuarioPersistido.revogarSessao();
        usuarioRepository.save(usuarioPersistido);
        return ResponseEntity.ok(Map.of("message", "Sessao encerrada com sucesso"));
    }

    @PostMapping("/troca-senha-inicial")
    @Transactional
    public ResponseEntity<?> trocarSenhaInicial(
            @AuthenticationPrincipal Usuario usuario,
            @RequestBody @Valid TrocaSenhaInicialDTO dados
    ) {
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                    .body(Map.of("erro", "Usuario nao autenticado"));
        }
        Usuario persistido = usuarioRepository.findByIdForUpdate(usuario.getId());
        if (persistido == null || !persistido.isTrocaSenhaObrigatoria()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("erro", "A conta nao exige troca inicial de senha"));
        }
        if (!passwordEncoder.matches(dados.senhaAtual(), persistido.getPassword())) {
            return ResponseEntity.badRequest().body(Map.of("erro", "A senha atual esta incorreta"));
        }
        if (!dados.novaSenha().equals(dados.confirmarNovaSenha())) {
            return ResponseEntity.badRequest().body(Map.of("erro", "A confirmacao da nova senha nao confere"));
        }
        if (dados.novaSenha().getBytes(StandardCharsets.UTF_8).length > 72) {
            return ResponseEntity.badRequest().body(Map.of("erro", "A nova senha excede o limite de 72 bytes"));
        }
        if (passwordEncoder.matches(dados.novaSenha(), persistido.getPassword())) {
            return ResponseEntity.badRequest().body(Map.of("erro", "Escolha uma senha diferente da credencial inicial"));
        }

        persistido.concluirTrocaSenhaInicial(passwordEncoder.encode(dados.novaSenha()));
        usuarioRepository.save(persistido);
        return ResponseEntity.noContent().build();
    }

    private ResponseEntity<LoginResponseDTO> respostaLogin(Usuario usuario, String token) {
        return ResponseEntity.ok(
                new LoginResponseDTO(token, usuario.getNome(), usuario.getEmail(), usuario.getRole(),
                        usuario.getUep(), usuario.isTrocaSenhaObrigatoria())
        );
    }
}
