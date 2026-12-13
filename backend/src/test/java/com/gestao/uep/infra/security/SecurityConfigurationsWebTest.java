package com.gestao.uep.infra.security;

import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.infra.auditoria.RequestId;
import com.gestao.uep.infra.auditoria.RequestIdFilter;
import com.gestao.uep.services.TokenService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.filter.ForwardedHeaderFilter;

@WebMvcTest(controllers = SecurityConfigurationsWebTest.SecurityProbeController.class)
@Tag("authorization-policy")
@Import({SecurityConfigurations.class, ApiSecurityErrorHandler.class,
        com.gestao.uep.controllers.ConfirmacaoEmailPageController.class,
        SecurityConfigurationsWebTest.SecurityProbeController.class,
        SecurityConfigurationsWebTest.SecurityTestBeans.class})
@TestPropertySource(properties = "app.cors.allowed-origins=http://localhost:5173")
class SecurityConfigurationsWebTest {

    private static final String REQUEST_ID = "00000000-0000-0000-0000-000000000245";

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private TokenService tokenService;

    private MockMvc mockMvc;

    @BeforeEach
    void configuraMockMvcComSuporteDoSpringSecurityTest() {
        mockMvc = webAppContextSetup(webApplicationContext)
                .addFilters(new RequestIdFilter(), new ForwardedHeaderFilter())
                .apply(springSecurity())
                .build();
    }

    @Test
    void rejeitaRotaPrivadaSemAutenticacao() throws Exception {
        mockMvc.perform(get("/api/private").header(RequestId.HEADER, REQUEST_ID))
                .andExpect(status().isForbidden())
                .andExpect(header().string(RequestId.HEADER, REQUEST_ID))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID));
    }

    @Test
    void exigeAutenticacaoParaRotaApiNovaCobertaPelaRegraPadrao() throws Exception {
        mockMvc.perform(get("/api/policy-gate/probe"))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void permiteRotaNovaAoUsuarioAposAutenticacao() throws Exception {
        mockMvc.perform(get("/api/policy-gate/probe"))
                .andExpect(status().isOk());
    }

    @Test
    void responde401ComBearerParaRotaAdministrativaSemAutenticacao() throws Exception {
        mockMvc.perform(get("/api/admin/probe").header(RequestId.HEADER, REQUEST_ID))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"))
                .andExpect(header().string(RequestId.HEADER, REQUEST_ID))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("AUTENTICACAO_NECESSARIA"))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID));
    }

    @Test
    void rejeitaBearerInvalidoPeloSecurityFilter() throws Exception {
        mockMvc.perform(get("/api/admin/probe")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer token-invalido"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));

        verify(tokenService).validarSessao("token-invalido");
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void permiteRotaAutenticadaMasBloqueiaRotaAdministrativaParaUsuarioComum() throws Exception {
        mockMvc.perform(get("/api/private"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/admin/probe").header(RequestId.HEADER, REQUEST_ID))
                .andExpect(status().isForbidden())
                .andExpect(header().string(RequestId.HEADER, REQUEST_ID))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void permiteRotaAdministrativaParaAdmin() throws Exception {
        mockMvc.perform(get("/api/admin/probe"))
                .andExpect(status().isOk());
    }

    @Test
    void responde401ComBearerParaRotasDeCanteirosETerrenoSemAutenticacao() throws Exception {
        mockMvc.perform(get("/api/canteiros/probe"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));

        mockMvc.perform(get("/api/olericultura/terreno"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    }

    @Test
    void responde401ComBearerParaEndpointMeSemAutenticacao() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    }

    @Test
    void responde401ComBearerParaEndpointLogoutSemAutenticacao() throws Exception {
        mockMvc.perform(post("/api/auth/logout").with(csrf()))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    }

    @Test
    void naoExpoeActuatorDeObservabilidadePeloPrefixoPublicoDaApi() throws Exception {
        for (String rotaPublica : new String[]{
                "/api/actuator/prometheus",
                "/api/actuator/metrics",
                "/api/actuator/metrics/jvm.memory.used",
                "/api/actuator/health",
                "/api/actuator/info"
        }) {
            mockMvc.perform(get(rotaPublica))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));
        }
    }

    @Test
    void bloqueiaRotasActuatorNaoAutorizadasEMetodosMutaveis() throws Exception {
        for (String rotaBloqueada : new String[]{
                "/actuator/info",
                "/actuator/env",
                "/actuator/beans",
                "/actuator/shutdown"
        }) {
            mockMvc.perform(get(rotaBloqueada))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));
        }

        mockMvc.perform(post("/actuator/prometheus").with(csrf()))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));

        mockMvc.perform(post("/actuator/health").with(csrf()))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));
    }

    @Test
    void permiteSomenteGetNosEndpointsInternosDeHealthEMetricas() throws Exception {
        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/actuator/metrics"))
                .andExpect(status().isNotFound());
    }

    @Test
    void permitePaginaEJavascriptPublicosDeConfirmacao() throws Exception {
        mockMvc.perform(get("/api/auth/confirmacao"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML));

        mockMvc.perform(get("/api/auth/confirmacao-script"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("application/javascript"));
    }

    @Test
    void exigeCsrfParaPostDeConfirmacaoDeEmail() throws Exception {
        mockMvc.perform(post("/api/auth/confirmar-email").content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void permiteEndpointMeParaUsuarioAutenticado() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void permiteEndpointLogoutParaUsuarioAutenticadoComCsrf() throws Exception {
        mockMvc.perform(post("/api/auth/logout").with(csrf()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void exigeCsrfParaOperacaoDeEscritaEmRotaProtegida() throws Exception {
        mockMvc.perform(post("/api/private").header(RequestId.HEADER, REQUEST_ID))
                .andExpect(status().isForbidden())
                .andExpect(header().string(RequestId.HEADER, REQUEST_ID))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"))
                .andExpect(jsonPath("$.requestId").value(REQUEST_ID));

        mockMvc.perform(post("/api/private").with(csrf()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void enviaHeadersDeSegurancaETrataSessaoComoStateless() throws Exception {
        mockMvc.perform(get("/api/private").secure(true))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Content-Security-Policy",
                        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"))
                .andExpect(header().string("Referrer-Policy",
                        "strict-origin-when-cross-origin"))
                .andExpect(header().string("Strict-Transport-Security",
                        "max-age=31536000 ; includeSubDomains"))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(result -> assertNull(result.getRequest().getSession(false)));
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void aplicaHstsQuandoProxyInformaProtocoloHttps() throws Exception {
        mockMvc.perform(get("/api/private").header("X-Forwarded-Proto", "https"))
                .andExpect(status().isOk())
                .andExpect(header().string("Strict-Transport-Security",
                        "max-age=31536000 ; includeSubDomains"));
    }

    @Test
    @WithMockUser(roles = "USUARIO")
    void aceitaCorsConfiguradoERejeitaOrigemNaoPermitida() throws Exception {
        mockMvc.perform(options("/api/private")
                        .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN,
                        "http://localhost:5173"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));

        mockMvc.perform(get("/api/private")
                        .header(HttpHeaders.ORIGIN, "https://evil.example"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    @RestController
    static class SecurityProbeController {

        @GetMapping("/api/private")
        String privateRoute() {
            return "private";
        }

        @GetMapping("/api/policy-gate/probe")
        String policyGateProbe() {
            return "policy-gate";
        }

        @PostMapping("/api/private")
        String privatePostRoute() {
            return "private-post";
        }

        @GetMapping("/api/admin/probe")
        String adminRoute() {
            return "admin";
        }

        @PostMapping("/api/auth/login")
        String publicPostRoute() {
            return "login";
        }

        @GetMapping("/api/auth/me")
        String meRoute() {
            return "me";
        }

        @PostMapping("/api/auth/logout")
        String logoutRoute() {
            return "logout";
        }

        @GetMapping("/api/canteiros/probe")
        String canteirosRoute() {
            return "canteiros";
        }

        @GetMapping("/api/olericultura/terreno")
        String terrenoRoute() {
            return "terreno";
        }
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class SecurityTestBeans {

        @Bean
        TokenService tokenService() {
            return mock(TokenService.class);
        }

        @Bean
        UsuarioRepository usuarioRepository() {
            return mock(UsuarioRepository.class);
        }

        @Bean
        SecurityFilter securityFilter(TokenService tokenService, UsuarioRepository usuarioRepository) {
            return new SecurityFilter(tokenService, usuarioRepository);
        }
    }
}
