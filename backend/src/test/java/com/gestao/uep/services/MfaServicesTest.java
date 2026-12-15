package com.gestao.uep.services;

import com.gestao.uep.domain.usuario.MfaLoginChallenge;
import com.gestao.uep.domain.usuario.MfaLoginChallengeRepository;
import com.gestao.uep.domain.usuario.MfaRecoveryCode;
import com.gestao.uep.domain.usuario.MfaRecoveryCodeRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.MfaChallengeDTO;
import com.gestao.uep.domain.usuario.dto.MfaSetupDTO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MfaServicesTest {

    private static final String CHAVE_VALIDA = "ChaveSecretaMfaParaTestesUnitariosComMaisDe32Chars2026!";

    @Mock
    private UsuarioRepository usuarioRepository;
    @Mock
    private MfaRecoveryCodeRepository recoveryCodeRepository;
    @Mock
    private MfaLoginChallengeRepository loginChallengeRepository;

    private TotpService totpService;
    private SecretEncryptionService encryptionService;
    private QrCodeSvgService qrCodeSvgService;
    private PasswordEncoder passwordEncoder;
    private MfaService mfaService;

    @BeforeEach
    void setUp() {
        totpService = new TotpService();
        encryptionService = new SecretEncryptionService(CHAVE_VALIDA);
        qrCodeSvgService = new QrCodeSvgService();
        passwordEncoder = new BCryptPasswordEncoder(4);
        mfaService = new MfaService(
                usuarioRepository,
                recoveryCodeRepository,
                loginChallengeRepository,
                passwordEncoder,
                totpService,
                encryptionService,
                qrCodeSvgService
        );
    }

    @Test
    void totpServiceDeveGerarSegredoValidarCodigoEGerarUri() {
        String segredo = totpService.gerarSegredo();
        assertNotNull(segredo);
        assertTrue(segredo.length() >= 32);

        String uri = totpService.uriProvisionamento("prof@belojardim.ifpe.edu.br", segredo);
        assertTrue(uri.startsWith("otpauth://totp/Terrarium%3Aprof%40belojardim.ifpe.edu.br?secret=" + segredo));

        long passoAtual = Instant.now().getEpochSecond() / 30;
        byte[] bytes = ReflectionTestUtils.invokeMethod(totpService, "decodificarBase32", segredo);
        String codigoValido = ReflectionTestUtils.invokeMethod(totpService, "codigoParaPasso", bytes, passoAtual);

        assertTrue(totpService.passoValido(segredo, codigoValido).isPresent());
        assertTrue(totpService.passoValido(segredo, "abc").isEmpty());
        assertTrue(totpService.passoValido(segredo, null).isEmpty());
        assertTrue(totpService.passoValido(segredo, "000000").isEmpty() || codigoValido.equals("000000"));

        assertThrows(IllegalArgumentException.class, () -> totpService.passoValido("", "123456"));
        assertThrows(IllegalArgumentException.class, () -> totpService.passoValido("INVALIDO!@#", "123456"));
    }

    @Test
    void secretEncryptionServiceDeveCifrarDecifrarEValidarChave() {
        String cifrado = encryptionService.cifrar("SEGREDO-TOTP-123");
        assertNotEquals("SEGREDO-TOTP-123", cifrado);
        assertEquals("SEGREDO-TOTP-123", encryptionService.decifrar(cifrado));

        assertThrows(IllegalStateException.class, () -> encryptionService.decifrar("invalido"));
        assertThrows(IllegalStateException.class, () -> new SecretEncryptionService("curta"));

        SecretEncryptionService semChave = new SecretEncryptionService("");
        assertThrows(IllegalStateException.class, () -> semChave.cifrar("abc"));
        assertThrows(IllegalStateException.class, () -> semChave.decifrar("abc"));
    }

    @Test
    void qrCodeSvgServiceDeveGerarSvgValidoERejeitarVazio() {
        String svg = qrCodeSvgService.gerar("otpauth://totp/Terrarium:test?secret=JBSWY3DPEHPK3PXP");
        assertTrue(svg.startsWith("<svg "));
        assertTrue(svg.endsWith("</svg>"));

        assertThrows(IllegalStateException.class, () -> qrCodeSvgService.gerar(""));
    }

    @Test
    void mfaServiceFluxoCompletoConfigurarAtivarDesafiarVerificarEDesativar() {
        UUID userId = UUID.randomUUID();
        Usuario usuario = new Usuario(userId, "Prof", "prof@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);

        when(usuarioRepository.findById(userId)).thenReturn(Optional.of(usuario));
        when(usuarioRepository.findByIdForUpdate(userId)).thenReturn(usuario);

        assertFalse(mfaService.status(userId).enabled());

        // Iniciar setup
        MfaSetupDTO setup = mfaService.iniciarConfiguracao(userId);
        assertNotNull(setup.secret());
        assertTrue(setup.qrCodeSvg().startsWith("<svg"));
        assertNotNull(usuario.getMfaSecretEncrypted());

        // Gerar código TOTP válido para ativação
        long passo = Instant.now().getEpochSecond() / 30;
        byte[] bytes = ReflectionTestUtils.invokeMethod(totpService, "decodificarBase32", setup.secret());
        String codigoTotp = ReflectionTestUtils.invokeMethod(totpService, "codigoParaPasso", bytes, passo);

        assertThrows(IllegalArgumentException.class, () -> mfaService.ativar(userId, "abc"));

        List<String> codigosRecuperacao = mfaService.ativar(userId, codigoTotp);
        assertEquals(10, codigosRecuperacao.size());
        assertTrue(usuario.isMfaEnabled());
        assertTrue(mfaService.status(userId).enabled());

        // Já ativo -> não pode iniciar novo setup
        assertThrows(IllegalStateException.class, () -> mfaService.iniciarConfiguracao(userId));

        // Criar desafio de login
        ArgumentCaptor<MfaLoginChallenge> challengeCaptor = ArgumentCaptor.forClass(MfaLoginChallenge.class);
        when(loginChallengeRepository.save(challengeCaptor.capture())).thenAnswer(inv -> inv.getArgument(0));
        MfaChallengeDTO desafio = mfaService.criarDesafio(usuario);
        assertTrue(desafio.mfaRequired());
        assertNotNull(desafio.challengeToken());

        MfaLoginChallenge salvo = challengeCaptor.getValue();
        when(loginChallengeRepository.findAtivoForUpdate(any(), any())).thenReturn(Optional.of(salvo));

        // Verificar desafio com código inválido incrementa tentativas
        assertNull(mfaService.verificarDesafio(desafio.challengeToken(), "000000"));
        assertEquals(1, salvo.getTentativas());

        // Verificar desafio com código de recuperação válido
        String recoveryRaw = codigosRecuperacao.get(0);
        MfaRecoveryCode recoveryEntity = new MfaRecoveryCode(usuario, passwordEncoder.encode(recoveryRaw.replace("-", "")));
        when(recoveryCodeRepository.findUnusedByUsuarioIdForUpdate(userId)).thenReturn(List.of(recoveryEntity));

        Usuario autenticado = mfaService.verificarDesafio(desafio.challengeToken(), recoveryRaw);
        assertNotNull(autenticado);
        assertNotNull(salvo.getConsumidoEm());
        assertNotNull(recoveryEntity.getUsadoEm());

        // Entradas vazias retornam null
        assertNull(mfaService.verificarDesafio("", "123456"));
        assertNull(mfaService.verificarDesafio("abc", ""));

        // Desativar com segundo código de recuperação
        String recoveryRaw2 = codigosRecuperacao.get(1);
        MfaRecoveryCode recoveryEntity2 = new MfaRecoveryCode(usuario, passwordEncoder.encode(recoveryRaw2.replace("-", "")));
        when(recoveryCodeRepository.findUnusedByUsuarioIdForUpdate(userId)).thenReturn(List.of(recoveryEntity2));

        assertThrows(IllegalArgumentException.class, () -> mfaService.desativar(userId, "invalido"));
        mfaService.desativar(userId, recoveryRaw2);
        assertFalse(usuario.isMfaEnabled());
        assertThrows(IllegalStateException.class, () -> mfaService.desativar(userId, recoveryRaw2));
        assertThrows(IllegalStateException.class, () -> mfaService.criarDesafio(usuario));
    }

    @Test
    void mfaServiceDeveRejeitarUsuarioInexistenteESetupNaoIniciado() {
        UUID id = UUID.randomUUID();
        when(usuarioRepository.findById(id)).thenReturn(Optional.empty());
        when(usuarioRepository.findByIdForUpdate(id)).thenReturn(null);

        assertThrows(IllegalArgumentException.class, () -> mfaService.status(id));
        assertThrows(IllegalArgumentException.class, () -> mfaService.iniciarConfiguracao(id));

        Usuario semSetup = new Usuario(id, "Sem Setup", "sem@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
        when(usuarioRepository.findByIdForUpdate(id)).thenReturn(semSetup);
        assertThrows(IllegalStateException.class, () -> mfaService.ativar(id, "123456"));
    }
}
