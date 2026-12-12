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
        fichaOlericultura.setStatusEntrega("pendente");
        fichaRepository.saveAndFlush(fichaOlericultura);
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura atualizada por Olericultura")))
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
    void professorFruticulturaNaoEditaFichaDeOlericulturaEAdminRecebe403EmRotasPedagogicas() throws Exception {
        String original = fichaOlericultura.getObs();
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(professorFruticultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Tentativa cross-UEP")))
                .andExpect(status().isForbidden());
        assertThat(fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow().getObs())
                .isEqualTo(original);

        // ADMIN e restrito ao gerenciamento de professores e nao possui acesso pedagogico
        mockMvc.perform(get("/api/canteiros").with(bearer(admin)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/canteiros/{id}/ficha", canteiroFruticultura.getId()).with(bearer(admin)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/canteiros/{id}/historico", canteiroOlericultura.getId()).with(bearer(admin)))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(admin)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Tentativa admin")))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/canteiros/{id}/responsaveis", canteiroOlericultura.getId())
                        .with(bearer(admin)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"alunoIds\":[],\"versao\":0,\"confirmarRemocao\":true}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/fruticultura/quadras/{id}", quadraFruticultura.getId()).with(bearer(admin)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/modelos-cultivo").with(bearer(admin)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/turmas").with(bearer(admin)))
                .andExpect(status().isForbidden());

        // ADMIN preserva acesso ao gerenciamento de professores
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
                        .content(fichaJsonComExtras("Cultura forjada", "aprovado", true,
                                "2026-12-05", "Parecer forjado", "2030-01-01")))
                .andExpect(status().isBadRequest());

        for (String statusInvalido : List.of(" aprovado ", "forjado", "   ")) {
            mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                            .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(fichaJsonComExtras("Cultura indevida", statusInvalido, null, null, null, null)))
                    .andExpect(status().isBadRequest());
        }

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
                        .content(fichaJsonComExtras("Cultura original " + suffix, "entregue", false,
                                null, null, "2030-01-01")))
                .andExpect(status().isBadRequest());

        FichaCampo persistida = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(persistida.getDataEntrega()).isEqualTo("2026-12-01");
        assertThat(persistida.getCultura()).isEqualTo("Cultura original " + suffix);
    }

    @Test
    void separacaoDeEntregaEAprovacaoBloqueiaAdminEPreservaFichaAprovada() throws Exception {
        // Admin nao pode aprovar ficha de campo (403)
        mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroOlericultura.getId())
                        .with(bearer(admin)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO(
                                        "Tentativa administrativa"))))
                .andExpect(status().isForbidden());

        // Aluno nao pode aprovar ficha (403)
        mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO(
                                        "Tentativa discente"))))
                .andExpect(status().isForbidden());

        // Professor de outra UEP nao pode aprovar (403)
        mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroOlericultura.getId())
                        .with(bearer(professorFruticultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO(
                                        "Tentativa outra UEP"))))
                .andExpect(status().isForbidden());

        // Professor da UEP correta aprova a ficha entregue
        mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO(
                                        "Parecer docente legitimo"))))
                .andExpect(status().isOk());

        FichaCampo aprovada = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(aprovada.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(aprovada.isVistoAssinado()).isTrue();
        assertThat(aprovada.getParecer()).isEqualTo("Parecer docente legitimo");
        assertThat(aprovada.getAprovadoPor().getId()).isEqualTo(professorOlericultura.getId());

        // Aprovacao duplicada retorna 409
        mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO(
                                        "Parecer duplicado"))))
                .andExpect(status().isConflict());

        // Aluno e professor nao podem editar ficha ja aprovada pelo fluxo comum (409)
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura apos aprovacao")))
                .andExpect(status().isConflict());

        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(fichaJson("Cultura docente apos aprovacao")))
                .andExpect(status().isConflict());

        // Alterar responsaveis apos aprovacao tambem e bloqueado (409)
        mockMvc.perform(put("/api/canteiros/{id}/responsaveis", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"alunoIds\":[],\"versao\":0,\"confirmarRemocao\":true}"))
                .andExpect(status().isConflict());

        FichaCampo preservada = fichaRepository.findByCanteiroId(canteiroOlericultura.getId()).orElseThrow();
        assertThat(preservada.getStatusEntrega()).isEqualTo("aprovado");
        assertThat(preservada.isVistoAssinado()).isTrue();
        assertThat(preservada.getParecer()).isEqualTo("Parecer docente legitimo");
        assertThat(preservada.getDataVisto()).isNotBlank();

        // Jackson estrito e escopado: login com campo extra continua aceito (401 credencial, nao 400)
        mockMvc.perform(post("/api/auth/login")
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"naoexiste@ifpe.edu.br\",\"senha\":\"errada\",\"campoExtra\":1}"))
                .andExpect(status().isUnauthorized());

        // Chaves duplicadas e payload vazio sao rejeitados nos contratos sensiveis (400)
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cultura\":\"A\",\"cultura\":\"B\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroOlericultura.getId())
                        .with(bearer(alunoOlericultura)).with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());

        // Endpoint de ciclos respeita UEP e bloqueia ADMIN (antes dos testes de trigger que abortam a transacao)
        mockMvc.perform(get("/api/canteiros/{id}/ciclos", canteiroOlericultura.getId())
                        .with(bearer(professorOlericultura)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/canteiros/{id}/ciclos", canteiroOlericultura.getId())
                        .with(bearer(professorFruticultura)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/canteiros/{id}/ciclos", canteiroOlericultura.getId())
                        .with(bearer(admin)))
                .andExpect(status().isForbidden());

        // Historico e protegido por trigger no banco contra UPDATE (sempre) e DELETE (padrao)
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                jdbcTemplate.update("UPDATE historico_fichas_campo SET autor_nome = 'Adulterado' WHERE canteiro_id = ?",
                        canteiroOlericultura.getId()))
                .isInstanceOf(org.springframework.dao.DataAccessException.class);
    }

    @Test
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void alunoEntregaPeloEndpointDedicadoEAprovacoesConcorrentesPreservamIntegridade() throws Exception {
        // Sem @Transactional no metodo para que as transacoes concorrentes enxerguem os dados no PostgreSQL
        String concSuffix = UUID.randomUUID().toString().substring(0, 8);
        Usuario alunoConc = salvarUsuario("Aluno Conc " + concSuffix, UsuarioRole.ALUNO, null);
        Usuario profConc1 = salvarUsuario("Prof Conc 1 " + concSuffix, UsuarioRole.PROFESSOR, "olericultura");
        Usuario profConc2 = salvarUsuario("Prof Conc 2 " + concSuffix, UsuarioRole.PROFESSOR, "olericultura");
        Canteiro canteiroConcorrencia = canteiroRepository.saveAndFlush(
                new Canteiro("authz-conc-" + concSuffix, "AC" + concSuffix, "Canteiro Concorrencia", "olericultura"));
        canteiroResponsavelRepository.saveAndFlush(
                new CanteiroResponsavel(canteiroConcorrencia, alunoConc, (short) 1));

        var executor = java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            // 1. Criacao simultanea da primeira ficha (CyclicBarrier sincroniza as duas threads)
            var barreira1 = new java.util.concurrent.CyclicBarrier(2);
            var f1 = executor.submit(() -> {
                barreira1.await();
                return mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(fichaJson("Alface concorrente 1")))
                        .andReturn().getResponse().getStatus();
            });
            var f2 = executor.submit(() -> {
                barreira1.await();
                return mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(fichaJson("Alface concorrente 2")))
                        .andReturn().getResponse().getStatus();
            });
            assertThat(List.of(f1.get(), f2.get())).allMatch(code -> code == 200);

            // 2. Entrega concorrente com edicao: serializavel (200+200 ou 200+409), termina entregue
            var barreira2 = new java.util.concurrent.CyclicBarrier(2);
            var e1 = executor.submit(() -> {
                barreira2.await();
                return mockMvc.perform(post("/api/canteiros/{id}/ficha/entrega", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf()))
                        .andReturn().getResponse().getStatus();
            });
            var e2 = executor.submit(() -> {
                barreira2.await();
                return mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(fichaJson("Alface durante entrega")))
                        .andReturn().getResponse().getStatus();
            });
            assertThat(e1.get()).isEqualTo(200);
            assertThat(e2.get()).isIn(200, 409);

            // Apos entrega, edicao e bloqueada (409) e entrega duplicada retorna 409
            mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroConcorrencia.getId())
                            .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(fichaJson("Tentativa pos entrega")))
                    .andExpect(status().isConflict());
            mockMvc.perform(post("/api/canteiros/{id}/ficha/entrega", canteiroConcorrencia.getId())
                            .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf()))
                    .andExpect(status().isConflict());

            // 3. Devolucao concorrente com aprovacao: exatamente uma 200 e uma 409
            var barreira3 = new java.util.concurrent.CyclicBarrier(2);
            var d1 = executor.submit(() -> {
                barreira3.await();
                return mockMvc.perform(post("/api/canteiros/{id}/ficha/devolucao", canteiroConcorrencia.getId())
                                .with(bearer(profConc1)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"justificativa\":\"Ajustar dados\"}"))
                        .andReturn().getResponse().getStatus();
            });
            var d2 = executor.submit(() -> {
                barreira3.await();
                return mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroConcorrencia.getId())
                                .with(bearer(profConc2)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"parecer\":\"Aprovacao concorrente\"}"))
                        .andReturn().getResponse().getStatus();
            });
            assertThat(List.of(d1.get(), d2.get())).containsExactlyInAnyOrder(200, 409);

            // Se devolucao venceu, aluno corrige e reentrega no ciclo 1 e testamos duas aprovacoes concorrentes;
            // se aprovacao venceu, reabrimos para ciclo 2, aluno entrega e testamos duas aprovacoes concorrentes.
            FichaCampo aposBarreira3 = fichaRepository.findByCanteiroId(canteiroConcorrencia.getId()).orElseThrow();
            if ("devolvida".equals(aposBarreira3.getStatusEntrega())) {
                assertThat(aposBarreira3.getCicloProducao()).isEqualTo(1);
                mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(fichaJson("Alface corrigida")))
                        .andExpect(status().isOk());
                mockMvc.perform(post("/api/canteiros/{id}/ficha/entrega", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf()))
                        .andExpect(status().isOk());
            } else {
                // Reabertura concorrente ja a partir de APROVADO
                var barreiraReab = new java.util.concurrent.CyclicBarrier(2);
                var r1 = executor.submit(() -> {
                    barreiraReab.await();
                    return mockMvc.perform(post("/api/canteiros/{id}/ficha/reabertura", canteiroConcorrencia.getId())
                                    .with(bearer(profConc1)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"justificativa\":\"Novo ciclo 2\"}"))
                            .andReturn().getResponse().getStatus();
                });
                var r2 = executor.submit(() -> {
                    barreiraReab.await();
                    return mockMvc.perform(post("/api/canteiros/{id}/ficha/reabertura", canteiroConcorrencia.getId())
                                    .with(bearer(profConc2)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"justificativa\":\"Novo ciclo duplicado\"}"))
                            .andReturn().getResponse().getStatus();
                });
                assertThat(List.of(r1.get(), r2.get())).containsExactlyInAnyOrder(200, 409);
                FichaCampo reaberta = fichaRepository.findByCanteiroId(canteiroConcorrencia.getId()).orElseThrow();
                assertThat(reaberta.getCicloProducao()).isEqualTo(2);
                assertThat(reaberta.getStatusEntrega()).isEqualTo("em_andamento");
                assertThat(jdbcCount("fichas_campo_ciclos", canteiroConcorrencia.getId())).isEqualTo(1);

                mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(fichaJson("Alface ciclo 2")))
                        .andExpect(status().isOk());
                mockMvc.perform(post("/api/canteiros/{id}/ficha/entrega", canteiroConcorrencia.getId())
                                .with(bearer(alunoConc)).with(SecurityMockMvcRequestPostProcessors.csrf()))
                        .andExpect(status().isOk());
            }

            long historicosAntesAprovacao = jdbcCount("historico_fichas_campo", canteiroConcorrencia.getId());

            // 4. Duas aprovacoes simultaneas: exatamente uma 200 e uma 409
            var barreira4 = new java.util.concurrent.CyclicBarrier(2);
            var a1 = executor.submit(() -> {
                barreira4.await();
                return mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroConcorrencia.getId())
                                .with(bearer(profConc1)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"parecer\":\"Aprovacao 1\"}"))
                        .andReturn().getResponse().getStatus();
            });
            var a2 = executor.submit(() -> {
                barreira4.await();
                return mockMvc.perform(post("/api/canteiros/{id}/ficha/aprovacao", canteiroConcorrencia.getId())
                                .with(bearer(profConc2)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"parecer\":\"Aprovacao 2\"}"))
                        .andReturn().getResponse().getStatus();
            });
            assertThat(List.of(a1.get(), a2.get())).containsExactlyInAnyOrder(200, 409);
            assertThat(jdbcCount("historico_fichas_campo", canteiroConcorrencia.getId()))
                    .isEqualTo(historicosAntesAprovacao + 1);

            FichaCampo aprovadaFinal = fichaRepository.findByCanteiroId(canteiroConcorrencia.getId()).orElseThrow();
            int cicloAntesReabertura = aprovadaFinal.getCicloProducao();

            // 5. Duas reaberturas simultaneas: exatamente uma 200 e uma 409, ciclo incrementa exatamente +1
            var barreira5 = new java.util.concurrent.CyclicBarrier(2);
            var rb1 = executor.submit(() -> {
                barreira5.await();
                return mockMvc.perform(post("/api/canteiros/{id}/ficha/reabertura", canteiroConcorrencia.getId())
                                .with(bearer(profConc1)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"justificativa\":\"Reabertura concorrente 1\"}"))
                        .andReturn().getResponse().getStatus();
            });
            var rb2 = executor.submit(() -> {
                barreira5.await();
                return mockMvc.perform(post("/api/canteiros/{id}/ficha/reabertura", canteiroConcorrencia.getId())
                                .with(bearer(profConc2)).with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"justificativa\":\"Reabertura concorrente 2\"}"))
                        .andReturn().getResponse().getStatus();
            });
            assertThat(List.of(rb1.get(), rb2.get())).containsExactlyInAnyOrder(200, 409);
            FichaCampo finalFicha = fichaRepository.findByCanteiroId(canteiroConcorrencia.getId()).orElseThrow();
            assertThat(finalFicha.getStatusEntrega()).isEqualTo("em_andamento");
            assertThat(finalFicha.getCicloProducao()).isEqualTo(cicloAntesReabertura + 1);
            // Campos operacionais de producao foram reinicializados para o novo ciclo
            assertThat(finalFicha.getCultura()).isNull();
            assertThat(finalFicha.getGrupo()).isNull();
            assertThat(finalFicha.getObs()).isNull();
            assertThat(jdbcCount("fichas_campo_ciclos", canteiroConcorrencia.getId()))
                    .isEqualTo(cicloAntesReabertura);

            // DELETE padrao e UPDATE mesmo com GUC habilitada sao sempre bloqueados pelo trigger
            org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                    jdbcTemplate.update("DELETE FROM historico_fichas_campo WHERE canteiro_id = ?",
                            canteiroConcorrencia.getId()))
                    .isInstanceOf(org.springframework.dao.DataAccessException.class);
            jdbcTemplate.execute((java.sql.Connection conn) -> {
                try (var st = conn.createStatement()) {
                    st.execute("SET app.allow_history_purge = 'true'");
                }
                return null;
            });
            try {
                org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                        jdbcTemplate.update("UPDATE historico_fichas_campo SET autor_nome = 'Bypass' WHERE canteiro_id = ?",
                                canteiroConcorrencia.getId()))
                        .isInstanceOf(org.springframework.dao.DataAccessException.class);
            } finally {
                jdbcTemplate.execute((java.sql.Connection conn) -> {
                    try (var st = conn.createStatement()) {
                        st.execute("RESET app.allow_history_purge");
                    }
                    return null;
                });
            }
        } finally {
            executor.shutdownNow();
            jdbcTemplate.execute((java.sql.Connection conn) -> {
                try (var st = conn.createStatement()) {
                    st.execute("SET app.allow_history_purge = 'true'");
                }
                return null;
            });
            try {
                jdbcTemplate.update("DELETE FROM historico_fichas_campo_alteracoes WHERE evento_id IN "
                        + "(SELECT id FROM historico_fichas_campo WHERE canteiro_id = ?)", canteiroConcorrencia.getId());
                jdbcTemplate.update("DELETE FROM historico_fichas_campo WHERE canteiro_id = ?", canteiroConcorrencia.getId());
                jdbcTemplate.update("DELETE FROM fichas_campo_ciclos WHERE canteiro_id = ?", canteiroConcorrencia.getId());
                jdbcTemplate.update("DELETE FROM fichas_campo WHERE canteiro_id = ?", canteiroConcorrencia.getId());
                jdbcTemplate.update("DELETE FROM canteiro_responsaveis WHERE canteiro_id = ?", canteiroConcorrencia.getId());
                jdbcTemplate.update("DELETE FROM canteiros WHERE id = ?", canteiroConcorrencia.getId());
                jdbcTemplate.update("DELETE FROM usuarios WHERE id IN (?, ?, ?)",
                        alunoConc.getId(), profConc1.getId(), profConc2.getId());
            } finally {
                jdbcTemplate.execute((java.sql.Connection conn) -> {
                    try (var st = conn.createStatement()) {
                        st.execute("RESET app.allow_history_purge");
                    }
                    return null;
                });
            }
        }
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
                .andExpect(status().isUnauthorized());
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

    private String fichaJson(String cultura) {
        try {
            return objectMapper.writeValueAsString(new AtualizarFichaCampoDTO(
                    "Grupo de teste", null, null, cultura, "2026-12-01", null, null, null,
                    null, null, null, "Observação do teste", null, null, null));
        } catch (Exception exception) {
            throw new AssertionError("Falha ao serializar payload do teste", exception);
        }
    }

    private String fichaJsonComExtras(String cultura, String status, Boolean visto, String dataVisto,
                                      String parecer, String dataEntrega) {
        try {
            var payload = new java.util.LinkedHashMap<String, Object>();
            payload.put("grupo", "Grupo de teste");
            payload.put("cultura", cultura);
            payload.put("dataPlantio", "2026-12-01");
            payload.put("obs", "Observação do teste");
            if (status != null) payload.put("statusEntrega", status);
            if (visto != null) payload.put("vistoAssinado", visto);
            if (dataVisto != null) payload.put("dataVisto", dataVisto);
            if (parecer != null) payload.put("parecer", parecer);
            if (dataEntrega != null) payload.put("dataEntrega", dataEntrega);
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
