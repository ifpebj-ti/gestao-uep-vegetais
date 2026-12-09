package com.gestao.uep.integration;


import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.gestao.uep.domain.canteiro.StatusFichaCampo;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.cultivo.ModeloCultivo;
import com.gestao.uep.domain.cultivo.ModeloCultivoRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavel;
import com.gestao.uep.domain.fruticultura.QuadraPomarResponsavelRepository;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarInputDTO;
import com.gestao.uep.domain.turma.TurmaRepository;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.TokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

/**
 * Boundary tests using the real JWT filter, controllers, services, repositories and PostgreSQL.
 */
@SpringBootTest
@ActiveProfiles("integration")
@Transactional
class AuthorizationBoundaryIT {

    @Autowired private WebApplicationContext context;
    private final ObjectMapper objectMapper = new ObjectMapper();
    @Autowired private TokenService tokenService;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private CanteiroRepository canteiroRepository;
    @Autowired private CanteiroResponsavelRepository canteiroResponsavelRepository;
    @Autowired private FichaCampoRepository fichaRepository;
    @Autowired private QuadraPomarRepository quadraRepository;
    @Autowired private QuadraPomarResponsavelRepository quadraResponsavelRepository;
    @Autowired private ModeloCultivoRepository modeloRepository;
    @Autowired private TurmaRepository turmaRepository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Value("${api.security.token.secret}") private String jwtSecret;

    private MockMvc mockMvc;
    private String suffix;
    private Usuario admin;
    private Usuario professorOlericultura;
    private Usuario professorFruticultura;
    private Usuario alunoOlericultura;
    private Usuario alunoFruticultura;
    private Canteiro canteiroOlericultura;
    private Canteiro canteiroFruticultura;
    private FichaCampo fichaOlericultura;
    private QuadraPomar quadraFruticultura;
    private QuadraPomar quadraFruticulturaSemVinculo;

    @BeforeEach
    void prepararFixtureIsolada() {
        mockMvc = webAppContextSetup(context).apply(springSecurity()).build();
        suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();

        admin = salvarUsuario("admin", UsuarioRole.ADMIN, null);
        professorOlericultura = salvarUsuario("prof-olericultura", UsuarioRole.PROFESSOR, "olericultura");
        professorFruticultura = salvarUsuario("prof-fruticultura", UsuarioRole.PROFESSOR, "fruticultura");
        alunoOlericultura = salvarUsuario("aluno-olericultura", UsuarioRole.ALUNO, null);
        alunoFruticultura = salvarUsuario("aluno-fruticultura", UsuarioRole.ALUNO, null);

        canteiroOlericultura = canteiroRepository.saveAndFlush(new Canteiro(
                "authz-ol-" + suffix, "AO" + suffix, "Canteiro Olericultura " + suffix, "olericultura"));
        canteiroFruticultura = canteiroRepository.saveAndFlush(new Canteiro(
                "authz-fr-" + suffix, "AF" + suffix, "Canteiro Fruticultura " + suffix, "fruticultura"));

        fichaOlericultura = new FichaCampo(canteiroOlericultura);
        fichaOlericultura.setGrupo("Grupo original " + suffix);
        fichaOlericultura.setCultura("Cultura original " + suffix);
        fichaOlericultura.setObs("Observação original " + suffix);
        fichaOlericultura.setStatusEntrega("entregue");
        fichaOlericultura.setDataEntrega("2026-12-01");
        fichaRepository.saveAndFlush(fichaOlericultura);

        FichaCampo fichaFruticultura = new FichaCampo(canteiroFruticultura);
        fichaFruticultura.setCultura("Cultura Fruticultura " + suffix);
        fichaFruticultura.setObs("Ficha protegida " + suffix);
        fichaRepository.saveAndFlush(fichaFruticultura);

        canteiroResponsavelRepository.saveAndFlush(
                new CanteiroResponsavel(canteiroOlericultura, alunoOlericultura, (short) 1));

        quadraFruticultura = quadraRepository.saveAndFlush(
                novaQuadra("QF" + suffix, "Quadra Fruticultura " + suffix));
        quadraFruticulturaSemVinculo = quadraRepository.saveAndFlush(
                novaQuadra("QX" + suffix, "Quadra sem vínculo " + suffix));
        quadraResponsavelRepository.saveAndFlush(
                new QuadraPomarResponsavel(quadraFruticultura, alunoFruticultura));
    }

    @Test
    void professoresConsultamSomenteSuaUepMesmoComParametroEIdManipulados() throws Exception {
        MvcResult resultado = mockMvc.perform(get("/api/canteiros")
                        .param("uep", "fruticultura")
                        .with(bearer(professorOlericultura)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode canteiros = objectMapper.readTree(resultado.getResponse().getContentAsString());
        List<String> ids = new ArrayList<>();
        canteiros.forEach(canteiro -> ids.add(canteiro.path("id").asText()));
        assertThat(ids).contains(canteiroOlericultura.getId()).doesNotContain(canteiroFruticultura.getId());

        mockMvc.perform(get("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/canteiros/{id}/ficha", canteiroFruticultura.getId())
                        .with(bearer(professorOlericultura)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(professorFruticultura)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/fruticultura/quadras/{id}", quadraFruticultura.getId())
                        .with(bearer(professorOlericultura)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/fruticultura/quadras/{id}", quadraFruticultura.getId())
                        .with(bearer(professorFruticultura)))
                .andExpect(status().isOk());
    }

    @Test
    void professoresPodemEditarRecursosDaPropriaUep() throws Exception {
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura atualizada por Olericultura", null,
                                null, null, null, null)))
                .andExpect(status().isOk());
        assertThat(fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow().getCultura())
                .isEqualTo("Cultura atualizada por Olericultura");

        QuadraPomarInputDTO edicao = new QuadraPomarInputDTO(
                quadraFruticultura.getCodigo(), "Quadra atualizada por Fruticultura",
                TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA, List.of("Banana"),
                0, 0, 2, 2, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE,
                BigDecimal.ZERO, quadraFruticultura.getVersao());
        mockMvc.perform(put("/api/fruticultura/quadras/{id}", quadraFruticultura.getId())
                        .with(bearer(professorFruticultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(edicao)))
                .andExpect(status().isOk());
        assertThat(quadraRepository.findAtivaComCulturasById(quadraFruticultura.getId())
                .orElseThrow().getNome()).isEqualTo("Quadra atualizada por Fruticultura");
    }

    @Test
    void professorOlericulturaNaoCriaEditaOuExcluiRecursosDeFruticultura() throws Exception {
        long quadrasAntes = quadraRepository.count();
        String payload = objectMapper.writeValueAsString(entradaQuadra("N" + suffix));

        mockMvc.perform(post("/api/fruticultura/quadras")
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/fruticultura/quadras/{id}", quadraFruticultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/fruticultura/quadras/{id}", quadraFruticultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isForbidden());

        assertThat(quadraRepository.count()).isEqualTo(quadrasAntes);
        assertThat(quadraRepository.findAtivaComCulturasById(quadraFruticultura.getId()))
                .get().extracting(QuadraPomar::getNome).isEqualTo(quadraFruticultura.getNome());
    }

    @Test
    void professorFruticulturaNaoEditaFichaDeOlericulturaEAdminMantemAcessoTransversal() throws Exception {
        String original = fichaOlericultura.getObs();
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(professorFruticultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Tentativa cross-UEP", "entregue", false, null, null, "2026-12-01")))
                .andExpect(status().isForbidden());
        assertThat(fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow().getObs())
                .isEqualTo(original);

        mockMvc.perform(get("/api/canteiros/{id}/ficha", canteiroFruticultura.getId()).with(bearer(admin)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/fruticultura/quadras/{id}", quadraFruticultura.getId()).with(bearer(admin)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/professores").with(bearer(admin)))
                .andExpect(status().isOk());
    }

    @Test
    void estudanteSoAcessaRecursosVinculadosERecebeNegacaoParaRotasDeProfessorEAdmin() throws Exception {
        mockMvc.perform(get("/api/canteiros/{id}", canteiroOlericultura.getId()).with(bearer(alunoOlericultura)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/canteiros/{id}", canteiroFruticultura.getId()).with(bearer(alunoOlericultura)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/canteiros/{id}", canteiroOlericultura.getId()).with(bearer(alunoFruticultura)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/fruticultura/quadras/{id}", quadraFruticultura.getId())
                        .with(bearer(alunoFruticultura)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/fruticultura/quadras/{id}", quadraFruticulturaSemVinculo.getId())
                        .with(bearer(alunoFruticultura)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/usuarios/alunos").with(bearer(alunoOlericultura)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/professores").with(bearer(alunoOlericultura)))
                .andExpect(status().isForbidden());
        long turmasAntes = turmaRepository.count();
        mockMvc.perform(post("/api/turmas").with(bearer(alunoOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\":\"Turma forjada\",\"anoSemestre\":\"2026.2\"}"))
                .andExpect(status().isForbidden());
        assertThat(turmaRepository.count()).isEqualTo(turmasAntes);
    }

    @Test
    void alunoNaoPodeForjarAprovacaoOuParecerDoProfessorERejeicaoNaoPersiste() throws Exception {
        long historicosAntes = jdbcCount("historico_fichas_campo", canteiroOlericultura.getId());
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura forjada", "aprovado", true,
                                "2026-12-05", "Parecer forjado", "2030-01-01")))
                .andExpect(status().isBadRequest());

        FichaCampo persistida = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(persistida.getCultura()).isEqualTo("Cultura original " + suffix);
        assertThat(persistida.getObs()).isEqualTo("Observação original " + suffix);
        assertThat(persistida.getStatusEntrega()).isEqualTo("entregue");
        assertThat(persistida.isVistoAssinado()).isFalse();
        assertThat(persistida.getDataVisto()).isNull();
        assertThat(persistida.getParecer()).isNull();
        assertThat(jdbcCount("historico_fichas_campo", canteiroOlericultura.getId())).isEqualTo(historicosAntes);
    }

    @Test
    void alunoNaoPodeForjarDataDeEntregaERejeicaoNaoPersiste() throws Exception {
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura original " + suffix, "entregue", false,
                                null, null, "2030-01-01")))
                .andExpect(status().isBadRequest());

        FichaCampo persistida = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(persistida.getDataEntrega()).isEqualTo("2026-12-01");
        assertThat(persistida.getCultura()).isEqualTo("Cultura original " + suffix);
    }

    @Test
    void alunoNaoPodeEnviarStatusComEspacosOuValorForjadoEProfessorEAdminPodemAvaliar() throws Exception {
        long historicosAntes = jdbcCount("historico_fichas_campo", canteiroOlericultura.getId());

        for (String statusInvalido : List.of(" aprovado ", "forjado", "   ")) {
            mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                            .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(fichaJsonComStatusBruto("Cultura indevida", statusInvalido)))
                    .andExpect(statusInvalido.trim().equalsIgnoreCase("aprovado")
                            ? status().isConflict()
                            : status().isBadRequest());
        }

        FichaCampo aposRejeicoes = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(aposRejeicoes.getCultura()).isEqualTo("Cultura original " + suffix);
        assertThat(aposRejeicoes.getStatusEntrega()).isEqualTo("entregue");
        assertThat(aposRejeicoes.isVistoAssinado()).isFalse();
        assertThat(jdbcCount("historico_fichas_campo", canteiroOlericultura.getId())).isEqualTo(historicosAntes);

        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura pendente", null, null, null, null, null)))
                .andExpect(status().isOk());
        assertThat(fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow().getStatusEntrega())
                .isEqualTo("entregue");

        mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO(
                                        "Parecer docente legitimo"))))
                .andExpect(status().isOk());
        FichaCampo avaliadaProfessor = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(avaliadaProfessor.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(avaliadaProfessor.isVistoAssinado()).isTrue();
        assertThat(avaliadaProfessor.getParecer()).isEqualTo("Parecer docente legitimo");

        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura após aprovação", null, null, null, null, null)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroOlericultura.getId())
                        .with(bearer(admin)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO(
                                        "Parecer administrativo legitimo"))))
                .andExpect(status().isOk());
        FichaCampo avaliadaAdmin = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(avaliadaAdmin.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(avaliadaAdmin.isVistoAssinado()).isTrue();
        assertThat(avaliadaAdmin.getParecer()).isEqualTo("Parecer administrativo legitimo");
    }

    @Test
    void alunoPodeSalvarConteudoDoProprioCanteiroMasAlteracaoInvalidaVistoAnterior() throws Exception {
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura do aluno", null, null, null, null, null)))
                .andExpect(status().isOk());

        FichaCampo depoisDoAluno = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(depoisDoAluno.getCultura()).isEqualTo("Cultura do aluno");
        assertThat(depoisDoAluno.getStatusEntrega()).isEqualTo("entregue");
        assertThat(depoisDoAluno.isVistoAssinado()).isFalse();

        depoisDoAluno.setStatusEntrega("aprovado");
        depoisDoAluno.setVistoAssinado(true);
        depoisDoAluno.setDataVisto("2026-12-05");
        depoisDoAluno.setParecer("Aprovado pelo professor");
        fichaRepository.saveAndFlush(depoisDoAluno);

        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura alterada após visto", null, null,
                                null, null, null)))
                .andExpect(status().isOk());

        FichaCampo reaberta = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(reaberta.getCultura()).isEqualTo("Cultura alterada após visto");
        assertThat(reaberta.getStatusEntrega()).isEqualTo("entregue");
        assertThat(reaberta.isVistoAssinado()).isFalse();
        assertThat(reaberta.getDataVisto()).isNull();
        assertThat(reaberta.getParecer()).isNull();
    }

    @Test
    void professorNaoMudaDeUepManipulandoPayloadEAlunoNaoVinculadoNaoPodeAdicionarOutroUsuario() throws Exception {
        long modelosAntes = modeloRepository.count();
        String modeloPayload = """
                {"cultura":"Modelo de teste","categoria":"hortalica","cicloDias":90,
                 "espacamentoLinhasM":1.0,"espacamentoPlantasM":0.3,"pesoMedioKgPorPlanta":1.0,
                 "unidadeProducao":"KG","fatorAproveitamento":0.8,"uep":"fruticultura"}
                """;
        var criado = mockMvc.perform(post("/api/modelos-cultivo")
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(modeloPayload))
                .andExpect(status().isOk())
                .andReturn();
        UUID modeloId = UUID.fromString(objectMapper.readTree(criado.getResponse().getContentAsString())
                .get("id").asText());
        assertThat(modeloRepository.findById(modeloId).orElseThrow().getUep()).isEqualTo("olericultura");
        assertThat(modeloRepository.count()).isEqualTo(modelosAntes + 1);

        mockMvc.perform(put("/api/canteiros/{id}/responsaveis", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ResponsaveisDTO(List.of(alunoFruticultura.getId()), 0L, false))))
                .andExpect(status().isForbidden());
        assertThat(canteiroResponsavelRepository.existsByCanteiroIdAndUsuarioId(
                canteiroOlericultura.getId(), alunoFruticultura.getId())).isFalse();
    }

    @Test
    void requisicaoSemAutenticacaoEProfessorEmRotaAdministrativaSaoNegados() throws Exception {
        mockMvc.perform(get("/api/canteiros"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/professores").with(bearer(professorOlericultura)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/professores").with(bearer(professorFruticultura)))
                .andExpect(status().isForbidden());
    }

    @Test
    void perfilDeSessaoUsaRoleEUepDoBancoIgnorandoClaimsAdulteradas() throws Exception {
        String tokenComClaimsAdulteradas = JWT.create()
                .withIssuer("gestao-uep-api")
                .withSubject(professorOlericultura.getId().toString())
                .withClaim("versaoSessao", professorOlericultura.getVersaoSessao())
                .withClaim("role", UsuarioRole.ADMIN.name())
                .withClaim("uep", "fruticultura")
                .withExpiresAt(java.time.Instant.now().plusSeconds(300))
                .sign(Algorithm.HMAC256(jwtSecret));

        MvcResult resultado = mockMvc.perform(get("/api/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenComClaimsAdulteradas))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode perfil = objectMapper.readTree(resultado.getResponse().getContentAsString());
        assertThat(perfil.path("id").asText()).isEqualTo(professorOlericultura.getId().toString());
        assertThat(perfil.path("role").asText()).isEqualTo(UsuarioRole.PROFESSOR.name());
        assertThat(perfil.path("uep").asText()).isEqualTo("olericultura");

        MvcResult canteiros = mockMvc.perform(get("/api/canteiros")
                        .param("uep", "fruticultura")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenComClaimsAdulteradas))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode lista = objectMapper.readTree(canteiros.getResponse().getContentAsString());
        List<String> ids = new ArrayList<>();
        lista.forEach(canteiro -> ids.add(canteiro.path("id").asText()));
        assertThat(ids).contains(canteiroOlericultura.getId()).doesNotContain(canteiroFruticultura.getId());

        mockMvc.perform(get("/api/admin/professores")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenComClaimsAdulteradas))
                .andExpect(status().isForbidden());
    }

    private Usuario salvarUsuario(String nome, UsuarioRole role, String uep) {
        Usuario usuario = new Usuario(nome + " " + suffix,
                nome + "." + suffix + "@example.test", "integration-hash", role, true);
        if (uep != null) {
            usuario.alterarUep(uep);
        }
        return usuarioRepository.saveAndFlush(usuario);
    }

    private QuadraPomar novaQuadra(String codigo, String nome) {
        return new QuadraPomar("authz-" + codigo, codigo, nome,
                TipoQuadraPomar.FRUTEIRA, TipoFruteira.BANANA, List.of("Banana"),
                0, 0, 2, 2, BigDecimal.ONE, BigDecimal.ONE,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO);
    }

    private QuadraPomarInputDTO entradaQuadra(String codigo) {
        return new QuadraPomarInputDTO(codigo, "Quadra criada no teste", TipoQuadraPomar.FRUTEIRA,
                TipoFruteira.BANANA, List.of("Banana"), 0, 0, 2, 2,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO, null);
    }

    private String fichaJson(String cultura, String status, Boolean visto, String dataVisto,
                             String parecer, String dataEntrega) {
        try {
            return objectMapper.writeValueAsString(new AtualizarFichaCampoDTO(
                    "Grupo de teste", null, null, cultura, "2026-12-01", null, null, null,
                    null, null, null, "Observação do teste", StatusFichaCampo.from(status), dataEntrega, visto,
                    dataVisto, parecer, null, null, null));
        } catch (Exception exception) {
            throw new AssertionError("Falha ao serializar payload do teste", exception);
        }
    }

    private String fichaJsonComStatusBruto(String cultura, String status) {
        try {
            com.fasterxml.jackson.databind.node.ObjectNode payload = objectMapper.valueToTree(new AtualizarFichaCampoDTO(
                    "Grupo de teste", null, null, cultura, "2026-12-01", null, null, null,
                    null, null, null, "Observação do teste", null, null, null,
                    null, null, null, null, null));
            payload.put("statusEntrega", status);
            return objectMapper.writeValueAsString(payload);
        } catch (Exception exception) {
            throw new AssertionError("Falha ao serializar payload do teste", exception);
        }
    }

    private RequestPostProcessor bearer(Usuario usuario) {
        String token = tokenService.gerarToken(usuario);
        return request -> {
            request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer " + token);
            return request;
        };
    }

    private long jdbcCount(String table, String canteiroId) {
        // Table names are fixed constants at call sites; canteiro ID is bound as a parameter.
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM " + table + " WHERE canteiro_id = ?",
                Long.class,
                canteiroId
        );
    }
}
