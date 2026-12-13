package com.gestao.uep.controllers;

import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.TerrenoUepDTO;
import com.gestao.uep.domain.fruticultura.CategoriaEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoPlantaPomar;
import com.gestao.uep.domain.fruticultura.SituacaoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.infra.auditoria.RequestId;
import com.gestao.uep.infra.auditoria.RequestIdFilter;
import com.gestao.uep.infra.security.ApiSecurityErrorHandler;
import com.gestao.uep.infra.security.SecurityConfigurations;
import com.gestao.uep.infra.security.SecurityFilter;
import com.gestao.uep.services.FruticulturaConflictException;
import com.gestao.uep.services.FruticulturaNotFoundException;
import com.gestao.uep.services.FruticulturaService;
import com.gestao.uep.services.TokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;

import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@WebMvcTest(controllers = FruticulturaController.class)
@Import({
        SecurityConfigurations.class,
        ApiSecurityErrorHandler.class,
        ApiExceptionHandler.class,
        FruticulturaControllerTest.TestBeans.class
})
@TestPropertySource(properties = "app.cors.allowed-origins=http://localhost:5173")
class FruticulturaControllerTest {

    private static final String REQUEST_ID = "00000000-0000-0000-0000-000000000245";

    @Autowired private WebApplicationContext context;
    @Autowired private FruticulturaService service;
    @Autowired private TokenService tokenService;
    @Autowired private UsuarioRepository usuarioRepository;

    private MockMvc mockMvc;
    private Usuario professor;
    private QuadraPomarDTO quadraDto;

    @BeforeEach
    void setUp() {
        reset(service, tokenService, usuarioRepository);
        mockMvc = webAppContextSetup(context)
                .addFilters(new RequestIdFilter())
                .apply(springSecurity())
                .build();
        professor = new Usuario(
                UUID.fromString("00000000-0000-0000-0000-000000000801"),
                "Prof Frut", "prof@ifpe.edu.br", "hash", null, UsuarioRole.PROFESSOR, true);
        professor.alterarUep("fruticultura");
        quadraDto = new QuadraPomarDTO(
                "banana", "BA", "Banana", "fruticultura", TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA,
                List.of("Banana"), 1, 1, 4, 2, BigDecimal.ONE, BigDecimal.ONE,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, true, 0, null, null,
                List.of(), List.of(), true
        );
    }

    @Test
    void responde401ComBearerQuandoSemAutenticacaoOuTokenInvalido() throws Exception {
        mockMvc.perform(get("/api/fruticultura/quadras"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));

        when(tokenService.validarSessao("jwt-expirado")).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/fruticultura/equipamentos")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer jwt-expirado"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    }

    @Test
    void exigeCsrfEmOperacoesDeEscrita() throws Exception {
        String payload = quadraJson("BA", 0);

        mockMvc.perform(post("/api/fruticultura/quadras")
                        .with(auth(professor))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isForbidden());

        when(service.criarQuadra(any(), any())).thenReturn(quadraDto);

        mockMvc.perform(post("/api/fruticultura/quadras")
                        .with(auth(professor))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("banana"));
    }

    @Test
    void cobreRotasDeQuadrasResponsaveisPlantasManejosEEquipamentos() throws Exception {
        UUID plantaId = UUID.fromString("00000000-0000-0000-0000-000000000810");
        UUID manejoId = UUID.fromString("00000000-0000-0000-0000-000000000811");
        UUID equipId = UUID.fromString("00000000-0000-0000-0000-000000000812");
        UUID alunoId = UUID.fromString("00000000-0000-0000-0000-000000000813");

        PlantaPomarDTO plantaDto = new PlantaPomarDTO(
                plantaId, "banana", "P-01", "Banana", 0, 0, EstadoPlantaPomar.ATIVA, 0, null, null);
        ManejoPomarDTO manejoDto = new ManejoPomarDTO(
                manejoId, "banana", plantaId, TipoManejoPomar.PODA, "Poda tecnica",
                Instant.parse("2026-01-10T10:00:00Z"), SituacaoManejoPomar.CONCLUIDO, professor.getId(), "Prof Frut");
        EquipamentoPomarDTO equipDto = new EquipamentoPomarDTO(
                equipId, "fruticultura", "Tesoura", CategoriaEquipamentoPomar.FERRAMENTA,
                10, 8, "unidades", EstadoEquipamentoPomar.EXCELENTE, "Armario A1",
                LocalDate.of(2026, 11, 10), true, 0);

        when(service.listarQuadras(any())).thenReturn(List.of(quadraDto));
        when(service.buscarQuadra(eq("banana"), any())).thenReturn(quadraDto);
        when(service.atualizarQuadra(eq("banana"), any(), any())).thenReturn(quadraDto);
        doNothing().when(service).removerQuadra(eq("banana"), any());
        when(service.substituirResponsaveis(eq("banana"), any(), any()))
                .thenReturn(List.of(new AlunoResumoDTO(alunoId, "Aluno", "aluno@discente.ifpe.edu.br")));
        when(service.listarPlantas(eq("banana"), any())).thenReturn(List.of(plantaDto));
        when(service.criarPlanta(eq("banana"), any(), any())).thenReturn(plantaDto);
        when(service.atualizarPlanta(eq(plantaId), any(), any())).thenReturn(plantaDto);
        when(service.listarManejos(eq("banana"), any())).thenReturn(List.of(manejoDto));
        when(service.criarManejo(eq("banana"), any(), any())).thenReturn(manejoDto);
        when(service.listarEquipamentos(any())).thenReturn(List.of(equipDto));
        when(service.criarEquipamento(any(), any())).thenReturn(equipDto);
        when(service.atualizarEquipamento(eq(equipId), any(), any())).thenReturn(equipDto);
        doNothing().when(service).removerEquipamento(eq(equipId), any());

        mockMvc.perform(get("/api/fruticultura/quadras").with(auth(professor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].tipo").value("fruteira"))
                .andExpect(jsonPath("$[0].tipoFruteira").value("banana"));

        mockMvc.perform(get("/api/fruticultura/quadras/banana").with(auth(professor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("banana"));

        mockMvc.perform(put("/api/fruticultura/quadras/banana").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(quadraJson("BA", 0)))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/fruticultura/quadras/banana").with(auth(professor)).with(csrf()))
                .andExpect(status().isNoContent());

        mockMvc.perform(put("/api/fruticultura/quadras/banana/responsaveis").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"alunoIds\":[\"" + alunoId + "\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(alunoId.toString()));

        mockMvc.perform(get("/api/fruticultura/quadras/banana/plantas").with(auth(professor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].estado").value("ativa"));

        String plantaJson = """
                {"codigo":"P-01","cultura":"Banana","coluna":0,"linha":0,"estado":"ativa","versao":0}
                """;
        mockMvc.perform(post("/api/fruticultura/quadras/banana/plantas").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(plantaJson))
                .andExpect(status().isCreated());

        mockMvc.perform(put("/api/fruticultura/plantas/" + plantaId).with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(plantaJson))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/fruticultura/quadras/banana/manejos").with(auth(professor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].tipo").value("poda"))
                .andExpect(jsonPath("$[0].situacao").value("concluido"));

        String manejoJson = """
                {"plantaId":"00000000-0000-0000-0000-000000000810","tipo":"poda","descricao":"Poda tecnica",
                "realizadoEm":"2026-01-10T10:00:00Z","situacao":"concluido"}
                """;
        mockMvc.perform(post("/api/fruticultura/quadras/banana/manejos").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(manejoJson))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/fruticultura/equipamentos").with(auth(professor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].categoria").value("ferramenta"))
                .andExpect(jsonPath("$[0].estado").value("excelente"));

        String equipJson = """
                {"nome":"Tesoura","categoria":"ferramenta","quantidadeTotal":10,"quantidadeDisponivel":8,
                "unidade":"unidades","estado":"excelente","localizacao":"Armario A1",
                "ultimaManutencao":"2026-11-10","versao":0}
                """;
        mockMvc.perform(post("/api/fruticultura/equipamentos").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(equipJson))
                .andExpect(status().isCreated());

        mockMvc.perform(put("/api/fruticultura/equipamentos/" + equipId).with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(equipJson))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/fruticultura/equipamentos/" + equipId).with(auth(professor)).with(csrf()))
                .andExpect(status().isNoContent());
    }

    @Test
    void traduz403e404e409SanitizadosEDiferenciaConflitoVersaoDeDuplicidade() throws Exception {
        when(service.buscarQuadra(eq("negada"), any())).thenThrow(new AccessDeniedException("sem acesso"));
        mockMvc.perform(get("/api/fruticultura/quadras/negada").with(auth(professor)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"))
                .andExpect(jsonPath("$.erro").value("Acesso negado"));

        when(service.buscarQuadra(eq("ausente"), any())).thenThrow(new FruticulturaNotFoundException("Quadra", "ausente"));
        mockMvc.perform(get("/api/fruticultura/quadras/ausente").with(auth(professor)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("RECURSO_NAO_ENCONTRADO"));

        when(service.criarQuadra(any(), any()))
                .thenThrow(FruticulturaConflictException.duplicidade("Codigo duplicado"));
        mockMvc.perform(post("/api/fruticultura/quadras").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(quadraJson("BA", 0)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CODIGO_DUPLICADO"));

        when(service.atualizarQuadra(eq("banana"), any(), any()))
                .thenThrow(new ObjectOptimisticLockingFailureException("com.gestao.uep.domain.fruticultura.QuadraPomar", "banana"));
        mockMvc.perform(put("/api/fruticultura/quadras/banana").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(quadraJson("BA", 0)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONFLITO_VERSAO"))
                .andExpect(jsonPath("$.erro", not(containsString("QuadraPomar"))));
    }

    @Test
    void retornaConflitoDeUnicidadeSemExporSql() throws Exception {
        SQLException uniqueViolation = new SQLException("duplicate key value violates unique constraint uk_quadras_pomar_codigo_ativo", "23505");
        doThrow(new DataIntegrityViolationException("erro", uniqueViolation))
                .when(service).criarQuadra(any(), any());
        mockMvc.perform(post("/api/fruticultura/quadras").with(auth(professor)).with(csrf())
                        .header(RequestId.HEADER, REQUEST_ID)
                        .contentType(MediaType.APPLICATION_JSON).content(quadraJson("BA", 0)))
                .andExpect(status().isConflict())
                .andExpect(header().string(RequestId.HEADER, REQUEST_ID))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID))
                .andExpect(jsonPath("$.codigo").value("CODIGO_DUPLICADO"))
                .andExpect(content().string(not(containsString("uk_quadras_pomar"))));
    }

    @Test
    void retornaConflitoDeIntegridadeNaoUnicaSemExporSql() throws Exception {
        SQLException foreignKeyViolation = new SQLException("foreign key constraint fk_privada", "23503");
        doThrow(new DataIntegrityViolationException("erro", foreignKeyViolation))
                .when(service).criarQuadra(any(), any());
        mockMvc.perform(post("/api/fruticultura/quadras").with(auth(professor)).with(csrf())
                        .header(RequestId.HEADER, REQUEST_ID)
                        .contentType(MediaType.APPLICATION_JSON).content(quadraJson("BA", 0)))
                .andExpect(status().isConflict())
                .andExpect(header().string(RequestId.HEADER, REQUEST_ID))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID))
                .andExpect(jsonPath("$.codigo").value("CONFLITO_INTEGRIDADE"))
                .andExpect(content().string(not(containsString("fk_privada"))));
    }

    @Test
    void distingueRotaAusenteMetodoInvalidoETipoDeMidiaInvalido() throws Exception {
        mockMvc.perform(get("/api/fruticultura/rota-inexistente").with(auth(professor)).header(RequestId.HEADER, REQUEST_ID))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("RECURSO_NAO_ENCONTRADO"))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID));

        mockMvc.perform(patch("/api/fruticultura/quadras").with(auth(professor)).with(csrf())
                        .header(RequestId.HEADER, REQUEST_ID))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.codigo").value("METODO_NAO_SUPORTADO"))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID));

        mockMvc.perform(post("/api/fruticultura/quadras").with(auth(professor)).with(csrf())
                        .header(RequestId.HEADER, REQUEST_ID)
                        .contentType(MediaType.TEXT_PLAIN).content("detalhe privado"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.codigo").value("TIPO_MIDIA_NAO_SUPORTADO"))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID));
    }

    @Test
    void rejeitaPayloadsInvalidosCom400IncluindoUuidNuloOverflowEEnumInvalido() throws Exception {
        mockMvc.perform(put("/api/fruticultura/quadras/banana/responsaveis").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"alunoIds\":[null]}"))
                .andExpect(status().isBadRequest());

        String overflow = """
                {"codigo":"BA","nome":"Banana","tipo":"fruteira","tipoFruteira":"banana","culturas":["Banana"],
                "origemXPx":1,"origemYPx":1,"colunas":4,"linhas":2,"passoXPx":10000000,"passoYPx":1,
                "larguraPx":1,"alturaPx":1,"rotacaoGraus":0,"versao":0}
                """;
        mockMvc.perform(post("/api/fruticultura/quadras").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(overflow))
                .andExpect(status().isBadRequest());

        String enumInvalido = """
                {"codigo":"BA","nome":"Banana","tipo":"desconhecido","tipoFruteira":"banana","culturas":["Banana"],
                "origemXPx":1,"origemYPx":1,"colunas":4,"linhas":2,"passoXPx":1,"passoYPx":1,
                "larguraPx":1,"alturaPx":1,"rotacaoGraus":0}
                """;
        mockMvc.perform(post("/api/fruticultura/quadras").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(enumInvalido))
                .andExpect(status().isBadRequest());
    }

    @Test
    void consultaEAtualizaTerrenoDaFruticultura() throws Exception {
        TerrenoUepDTO dto = new TerrenoUepDTO(
                "fruticultura",
                "UEP Fruticultura - Pomar Experimental",
                new BigDecimal("160.00"),
                new BigDecimal("135.00"),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                new BigDecimal("1.00"),
                TipoFormatoTerreno.RETANGULAR,
                new BigDecimal("21600.00"),
                1L,
                Instant.now()
        );
        when(service.buscarTerreno(any())).thenReturn(dto);
        when(service.atualizarTerreno(any(), any())).thenReturn(dto);

        mockMvc.perform(get("/api/fruticultura/terreno").with(auth(professor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.uep").value("fruticultura"))
                .andExpect(jsonPath("$.largura").value(160.00))
                .andExpect(jsonPath("$.comprimento").value(135.00));

        String payload = """
                {"nomeArea":"UEP Fruticultura - Pomar Experimental","largura":160.00,"comprimento":135.00,
                "espacamentoGrade":1.00,"tipoFormato":"RETANGULAR","versao":0}
                """;
        mockMvc.perform(put("/api/fruticultura/terreno").with(auth(professor)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versao").value(1));
    }

    private org.springframework.test.web.servlet.request.RequestPostProcessor auth(Usuario usuario) {
        return authentication(new UsernamePasswordAuthenticationToken(usuario, null, usuario.getAuthorities()));
    }

    private String quadraJson(String codigo, long versao) {
        return """
                {"codigo":"%s","nome":"Banana","tipo":"fruteira","tipoFruteira":"banana","culturas":["Banana"],
                "origemXPx":1,"origemYPx":1,"colunas":4,"linhas":2,"passoXPx":1,"passoYPx":1,
                "larguraPx":1,"alturaPx":1,"rotacaoGraus":0,"versao":%d}
                """.formatted(codigo, versao);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class TestBeans {
        @Bean FruticulturaService fruticulturaService() { return mock(FruticulturaService.class); }
        @Bean TokenService tokenService() { return mock(TokenService.class); }
        @Bean UsuarioRepository usuarioRepository() { return mock(UsuarioRepository.class); }
        @Bean SecurityFilter securityFilter(TokenService tokenService, UsuarioRepository usuarioRepository) {
            return new SecurityFilter(tokenService, usuarioRepository);
        }
    }
}
