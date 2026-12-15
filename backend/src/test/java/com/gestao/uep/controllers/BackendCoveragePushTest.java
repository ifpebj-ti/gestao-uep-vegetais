package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.AceitarConviteProfessorDTO;
import com.gestao.uep.domain.usuario.dto.DadosProfessorDTO;
import com.gestao.uep.domain.usuario.dto.ProfessorAdminDTO;
import com.gestao.uep.services.CanteiroAuthorizationService;
import com.gestao.uep.services.ConviteProfessorService;
import com.gestao.uep.services.ConviteProfessorService.EnvioEmail;
import com.gestao.uep.services.ProfessorAdminService;
import com.gestao.uep.services.ProfessorAdminService.ResultadoAlteracao;
import com.gestao.uep.services.RateLimitService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BackendCoveragePushTest {

    @Mock private ConviteProfessorService conviteProfessorService;
    @Mock private RateLimitService rateLimitService;
    @Mock private ProfessorAdminService professorAdminService;
    @Mock private CanteiroResponsavelRepository responsavelRepository;
    @Mock private HttpServletRequest request;

    @Test
    void deveCobrirConviteProfessorController() {
        ConviteProfessorController controller = new ConviteProfessorController(conviteProfessorService, rateLimitService);
        when(rateLimitService.clientIp(request)).thenReturn("127.0.0.1");

        var ok = controller.aceitar(new AceitarConviteProfessorDTO("tok-1", "SenhaForte123!"), request);
        assertEquals(HttpStatus.OK, ok.getStatusCode());
        verify(conviteProfessorService).aceitar("tok-1", "SenhaForte123!");

        String senhaLonga = "a".repeat(73);
        assertThrows(ResponseStatusException.class, () ->
                controller.aceitar(new AceitarConviteProfessorDTO("tok-1", senhaLonga), request));
    }

    @Test
    void deveCobrirProfessorAdminControllerComRateLimitEFalhaEnvio() {
        ProfessorAdminController controller = new ProfessorAdminController(professorAdminService, rateLimitService);
        Usuario admin = new Usuario(UUID.randomUUID(), "Admin", "admin@belojardim.ifpe.edu.br", "hash", null, UsuarioRole.ADMIN, true);
        UUID profId = UUID.randomUUID();
        ProfessorAdminDTO dtoPendente = new ProfessorAdminDTO(
                profId, "Prof", "prof@belojardim.ifpe.edu.br", Uep.OLERICULTURA, Instant.now(), true, false, true
        );
        ProfessorAdminDTO dtoAtivo = new ProfessorAdminDTO(
                profId, "Prof", "prof@belojardim.ifpe.edu.br", Uep.FRUTICULTURA, Instant.now(), true, true, false
        );
        DadosProfessorDTO dados = new DadosProfessorDTO("Prof", "prof@belojardim.ifpe.edu.br", Uep.OLERICULTURA);

        when(professorAdminService.listar()).thenReturn(List.of(dtoPendente));
        assertEquals(1, controller.listar().size());

        EnvioEmail envioFalhou = mock(EnvioEmail.class);
        when(envioFalhou.foiEnviado()).thenReturn(false);
        EnvioEmail envioOk = mock(EnvioEmail.class);
        when(envioOk.foiEnviado()).thenReturn(true);

        when(professorAdminService.criar(admin, dados))
                .thenReturn(new ResultadoAlteracao(dtoPendente, envioFalhou));
        assertEquals(HttpStatus.ACCEPTED, controller.criar(admin, dados, request).getStatusCode());

        when(professorAdminService.atualizar(admin, profId, dados))
                .thenReturn(new ResultadoAlteracao(dtoAtivo, envioFalhou));
        assertEquals(HttpStatus.ACCEPTED, controller.atualizar(admin, profId, dados, request).getStatusCode());

        when(professorAdminService.reenviarConvite(admin, profId))
                .thenReturn(new ResultadoAlteracao(dtoPendente, envioOk));
        assertEquals(HttpStatus.OK, controller.reenviarConvite(admin, profId, request).getStatusCode());

        when(professorAdminService.alterarUep(admin, profId, Uep.FRUTICULTURA)).thenReturn(dtoAtivo);
        assertEquals(Uep.FRUTICULTURA, controller.alterarUep(admin, profId, new ProfessorAdminController.AlterarUepDTO(Uep.FRUTICULTURA)).uep());

        when(professorAdminService.alterarStatus(admin, profId, false)).thenReturn(dtoAtivo);
        assertNotNull(controller.alterarStatus(admin, profId, new ProfessorAdminController.AlterarStatusDTO(false)));
    }

    @Test
    void deveCobrirCanteiroAuthorizationServiceRegrasDeLeituraEGestao() {
        CanteiroAuthorizationService auth = new CanteiroAuthorizationService(responsavelRepository);
        Usuario profOleri = new Usuario(UUID.randomUUID(), "Prof", "p@belojardim.ifpe.edu.br", "h", null, UsuarioRole.PROFESSOR, true);
        profOleri.alterarUep(Uep.OLERICULTURA);
        Usuario profFruti = new Usuario(UUID.randomUUID(), "ProfF", "pf@belojardim.ifpe.edu.br", "h", null, UsuarioRole.PROFESSOR, true);
        profFruti.alterarUep(Uep.FRUTICULTURA);
        Usuario alunoOleri = new Usuario(UUID.randomUUID(), "Aluno", "a@discente.ifpe.edu.br", "h", null, UsuarioRole.ALUNO, true);
        alunoOleri.alterarUep(Uep.OLERICULTURA);
        Usuario admin = new Usuario(UUID.randomUUID(), "Admin", "adm@belojardim.ifpe.edu.br", "h", null, UsuarioRole.ADMIN, true);

        Canteiro canteiro = new Canteiro("c-01", "C01", "Canteiro 01", Uep.OLERICULTURA);

        assertDoesNotThrow(() -> auth.exigirLeituraOlericultura(profOleri));
        assertDoesNotThrow(() -> auth.exigirLeituraOlericultura(alunoOleri));
        assertThrows(AccessDeniedException.class, () -> auth.exigirLeituraOlericultura(null));
        assertThrows(AccessDeniedException.class, () -> auth.exigirLeituraOlericultura(profFruti));
        assertThrows(AccessDeniedException.class, () -> auth.exigirLeituraOlericultura(admin));

        assertDoesNotThrow(() -> auth.exigirGestaoOlericultura(profOleri));
        assertThrows(AccessDeniedException.class, () -> auth.exigirGestaoOlericultura(alunoOleri));
        assertThrows(AccessDeniedException.class, () -> auth.exigirGestaoOlericultura(profFruti));
        assertThrows(AccessDeniedException.class, () -> auth.exigirGestaoOlericultura(null));

        assertDoesNotThrow(() -> auth.exigirLeitura(canteiro, profOleri));
        assertThrows(AccessDeniedException.class, () -> auth.exigirLeitura(canteiro, alunoOleri));
        when(responsavelRepository.existsByCanteiroIdAndUsuarioId("c-01", alunoOleri.getId())).thenReturn(true);
        assertDoesNotThrow(() -> auth.exigirLeitura(canteiro, alunoOleri));
        assertThrows(AccessDeniedException.class, () -> auth.exigirLeitura(canteiro, profFruti));
    }
}
