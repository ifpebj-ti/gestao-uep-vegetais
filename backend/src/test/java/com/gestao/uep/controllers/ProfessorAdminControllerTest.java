package com.gestao.uep.controllers;

import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.dto.DadosProfessorDTO;
import com.gestao.uep.domain.usuario.dto.ProfessorAdminDTO;
import com.gestao.uep.infra.auditoria.RequestId;
import com.gestao.uep.infra.auditoria.RequestIdFilter;
import com.gestao.uep.services.ProfessorAdminService;
import com.gestao.uep.services.ProfessorAdminService.ResultadoAlteracao;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.json.JsonCompareMode.STRICT;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProfessorAdminControllerTest {

    @Test
    void usaEnvelopeComumParaIdentificadorInvalido() throws Exception {
        String requestId = "00000000-0000-0000-0000-000000000245";
        var mvc = MockMvcBuilders.standaloneSetup(new ProfessorAdminController(mock(ProfessorAdminService.class)))
                .setControllerAdvice(new ApiExceptionHandler())
                .addFilters(new RequestIdFilter())
                .build();

        mvc.perform(post("/api/admin/professores/id-invalido/reenviar-convite")
                        .header(RequestId.HEADER, requestId))
                .andExpect(status().isBadRequest())
                .andExpect(header().string(RequestId.HEADER, requestId))
                .andExpect(content().json("""
                        {"codigo":"DADOS_INVALIDOS","erro":"Revise os dados enviados","requestId":"%s"}
                        """.formatted(requestId), STRICT));
    }

    @Test
    void usaCodigoDeConflitoDeEstadoQuandoNaoHaConvitePendente() throws Exception {
        String requestId = "00000000-0000-0000-0000-000000000245";
        UUID id = UUID.randomUUID();
        var service = mock(ProfessorAdminService.class);
        when(service.reenviarConvite(null, id)).thenThrow(
                new ResponseStatusException(HttpStatus.CONFLICT, "O professor não tem convite pendente"));
        var mvc = MockMvcBuilders.standaloneSetup(new ProfessorAdminController(service))
                .setControllerAdvice(new ApiExceptionHandler())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .addFilters(new RequestIdFilter())
                .build();

        mvc.perform(post("/api/admin/professores/{id}/reenviar-convite", id)
                        .header(RequestId.HEADER, requestId))
                .andExpect(status().isConflict())
                .andExpect(header().string(RequestId.HEADER, requestId))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().json("""
                        {"codigo":"CONFLITO_ESTADO","erro":"O estado atual do recurso impede a operação","requestId":"%s"}
                        """.formatted(requestId), STRICT));
    }

    @Test
    void passaAdministradorAutenticadoParaTodasAsMutacoes() throws Exception {
        Usuario administrador = new Usuario(
                UUID.randomUUID(), "Admin", "admin@example.org", "hash", null, UsuarioRole.ADMIN, true);
        UUID id = UUID.randomUUID();
        var dados = new DadosProfessorDTO("Ana", "ana@belojardim.ifpe.edu.br", "olericultura");
        var professor = new ProfessorAdminDTO(id, dados.nome(), dados.email(), dados.uep(),
                Instant.now(), true, true, false);
        var resultado = new ResultadoAlteracao(professor, null);
        ProfessorAdminService service = mock(ProfessorAdminService.class);
        when(service.criar(administrador, dados)).thenReturn(resultado);
        when(service.atualizar(administrador, id, dados)).thenReturn(resultado);
        when(service.alterarUep(administrador, id, dados.uep())).thenReturn(professor);
        when(service.alterarStatus(administrador, id, true)).thenReturn(professor);
        when(service.reenviarConvite(administrador, id)).thenReturn(resultado);

        var mvc = MockMvcBuilders.standaloneSetup(new ProfessorAdminController(service))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
        String json = """
                {"nome":"Ana","email":"ana@belojardim.ifpe.edu.br","uep":"olericultura"}
                """;
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                administrador, null, administrador.getAuthorities()));
        try {
            mvc.perform(post("/api/admin/professores").contentType(MediaType.APPLICATION_JSON).content(json))
                    .andExpect(status().isCreated());
            mvc.perform(put("/api/admin/professores/{id}", id).contentType(MediaType.APPLICATION_JSON).content(json))
                    .andExpect(status().isOk());
            mvc.perform(patch("/api/admin/professores/{id}/uep", id).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"uep\":\"olericultura\"}"))
                    .andExpect(status().isOk());
            mvc.perform(patch("/api/admin/professores/{id}/status", id).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"ativo\":true}"))
                    .andExpect(status().isOk());
            mvc.perform(post("/api/admin/professores/{id}/reenviar-convite", id)).andExpect(status().isOk());
        } finally {
            SecurityContextHolder.clearContext();
        }

        verify(service).criar(administrador, dados);
        verify(service).atualizar(administrador, id, dados);
        verify(service).alterarUep(administrador, id, dados.uep());
        verify(service).alterarStatus(administrador, id, true);
        verify(service).reenviarConvite(administrador, id);
    }
}
