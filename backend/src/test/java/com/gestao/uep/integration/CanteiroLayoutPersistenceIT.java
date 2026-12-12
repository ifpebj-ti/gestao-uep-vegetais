package com.gestao.uep.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.CanteiroService;
import com.gestao.uep.services.TokenService;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.web.context.WebApplicationContext;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

/**
 * Testes de integracao reais com PostgreSQL, Flyway V19/V20/V21, JWT, CSRF
 * e isolamento por UEP para persistencia e gestao do layout dos canteiros da UEP Olericultura (Issue #158).
 */
@SpringBootTest
@ActiveProfiles("integration")
class CanteiroLayoutPersistenceIT {

    @Autowired private WebApplicationContext context;
    @Autowired private DataSource dataSource;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private TokenService tokenService;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private CanteiroRepository canteiroRepository;
    @Autowired private CanteiroResponsavelRepository responsavelRepository;
    @Autowired private FichaCampoRepository fichaRepository;
    @Autowired private HistoricoFichaCampoRepository historicoRepository;
    @Autowired private TerrenoUepRepository terrenoRepository;
    @Autowired private CanteiroService canteiroService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mockMvc;
    private String suffix;
    private final List<String> canteirosCriados = new ArrayList<>();
    private final List<UUID> usuariosCriados = new ArrayList<>();
    private BigDecimal terrenoLarguraOriginal;
    private BigDecimal terrenoComprimentoOriginal;
    private String terrenoNomeOriginal;

    private Usuario professorOlericultura;
    private Usuario outroProfessorOlericultura;
    private Usuario professorFruticultura;
    private Usuario alunoOlericultura;
    private Usuario alunoOlericulturaB;
    private Usuario alunoFruticultura;
    private Usuario alunoSemUep;
    private Usuario admin;
    private Usuario professorDesabilitado;
    private String tokenProfessorAntesDeDesabilitar;

    @BeforeEach
    void prepararAmbiente() {
        mockMvc = webAppContextSetup(context).apply(springSecurity()).build();
        suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();

        TerrenoUep terreno = terrenoRepository.findById("olericultura").orElseThrow();
        terrenoLarguraOriginal = terreno.getLarguraM();
        terrenoComprimentoOriginal = terreno.getComprimentoM();
        terrenoNomeOriginal = terreno.getNomeArea();

        professorOlericultura = criarUsuario("Prof Ol", UsuarioRole.PROFESSOR, "olericultura", true);
        outroProfessorOlericultura = criarUsuario("Outro Prof Ol", UsuarioRole.PROFESSOR, "olericultura", true);
        professorFruticultura = criarUsuario("Prof Fr", UsuarioRole.PROFESSOR, "fruticultura", true);
        alunoOlericultura = criarUsuario("Aluno Ol", UsuarioRole.ALUNO, "olericultura", true);
        alunoOlericulturaB = criarUsuario("Aluno Ol B", UsuarioRole.ALUNO, "olericultura", true);
        alunoFruticultura = criarUsuario("Aluno Fr", UsuarioRole.ALUNO, "fruticultura", true);
        alunoSemUep = criarUsuario("Aluno Sem", UsuarioRole.ALUNO, null, true);
        admin = criarUsuario("Admin", UsuarioRole.ADMIN, null, true);
        professorDesabilitado = criarUsuario("Prof Off", UsuarioRole.PROFESSOR, "olericultura", true);
        tokenProfessorAntesDeDesabilitar = tokenService.gerarToken(professorDesabilitado);
        professorDesabilitado.desativar();
        professorDesabilitado = usuarioRepository.saveAndFlush(professorDesabilitado);
    }

    @AfterEach
    void limparDadosCriados() {
        // O historico e append-only durante a execucao da aplicacao. O teardown
        // sintetico usa a chave de sessao documentada na migration V20 para
        // remover somente os dados criados por este teste.
        jdbcTemplate.execute("SET SESSION app.allow_history_purge = 'true'");
        try {
        for (String canteiroId : canteirosCriados) {
            jdbcTemplate.update(
                    "DELETE FROM historico_fichas_campo_alteracoes WHERE evento_id IN "
                            + "(SELECT id FROM historico_fichas_campo WHERE canteiro_id = ?)",
                    canteiroId);
            jdbcTemplate.update("DELETE FROM historico_fichas_campo WHERE canteiro_id = ?", canteiroId);
            jdbcTemplate.update("DELETE FROM fichas_campo WHERE canteiro_id = ?", canteiroId);
            jdbcTemplate.update("DELETE FROM canteiro_responsaveis WHERE canteiro_id = ?", canteiroId);
            jdbcTemplate.update("DELETE FROM canteiros WHERE id = ?", canteiroId);
        }
        } finally {
            jdbcTemplate.execute("RESET app.allow_history_purge");
        }
        canteirosCriados.clear();

        jdbcTemplate.update(
                "UPDATE terrenos_uep SET nome_area = ?, largura_m = ?, comprimento_m = ?, atualizado_por = NULL WHERE uep = 'olericultura'",
                terrenoNomeOriginal, terrenoLarguraOriginal, terrenoComprimentoOriginal);

        for (UUID usuarioId : usuariosCriados) {
            jdbcTemplate.update("DELETE FROM usuarios WHERE id = ?", usuarioId);
        }
        usuariosCriados.clear();
    }

    @Test
    void executaUpgradeDeV18ParaV21PreservandoCanteirosFichasHistoricoEResponsaveisERemovendoUepResponsaveis() {
        String schema = "it_upgrade_v18_v21";
        jdbcTemplate.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        jdbcTemplate.execute("CREATE SCHEMA " + schema);
        try {
            Flyway ateV18 = Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .locations("classpath:db/migration")
                    .target("18")
                    .load();
            ateV18.migrate();

            UUID alunoId = UUID.randomUUID();
            UUID fichaId = UUID.randomUUID();
            UUID eventoId = UUID.randomUUID();
            UUID altId = UUID.randomUUID();
            UUID respId = UUID.randomUUID();

            jdbcTemplate.update(
                    "INSERT INTO " + schema + ".usuarios (id, nome, email, senha, role, email_verificado, ativo, versao_sessao, uep) "
                            + "VALUES (?, 'Aluno Legado', 'legado@discente.ifpe.edu.br', 'hash', 'ALUNO', TRUE, TRUE, 0, 'olericultura')",
                    alunoId);
            jdbcTemplate.update(
                    "INSERT INTO " + schema + ".canteiro_responsaveis (id, canteiro_id, usuario_id, ordem) VALUES (?, 'c-01', ?, 1)",
                    respId, alunoId);
            jdbcTemplate.update(
                    "INSERT INTO " + schema + ".fichas_campo (id, canteiro_id, canteiro_codigo, cultura, status_entrega) "
                            + "VALUES (?, 'c-01', 'C01', 'Alface Legada', 'entregue')",
                    fichaId);
            jdbcTemplate.update(
                    "INSERT INTO " + schema + ".historico_fichas_campo (id, canteiro_id, usuario_id, autor_nome, autor_papel, data_hora) "
                            + "VALUES (?, 'c-01', ?, 'Aluno Legado', 'ALUNO', CURRENT_TIMESTAMP)",
                    eventoId, alunoId);
            jdbcTemplate.update(
                    "INSERT INTO " + schema + ".historico_fichas_campo_alteracoes (id, evento_id, campo, valor_anterior, valor_novo) "
                            + "VALUES (?, ?, 'cultura', NULL, 'Alface Legada')",
                    altId, eventoId);

            Flyway ateV21 = Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .locations("classpath:db/migration")
                    .load();
            ateV21.migrate();

            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM " + schema + ".canteiros WHERE uep = 'olericultura' AND ativo = TRUE",
                    Integer.class)).isEqualTo(31);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT pos_x FROM " + schema + ".canteiros WHERE id = 'c-01'",
                    BigDecimal.class)).isEqualByComparingTo("5.00");
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT rotacao_rad FROM " + schema + ".canteiros WHERE id = 'minhocario'",
                    BigDecimal.class)).isEqualByComparingTo("-0.3500");
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT cultura FROM " + schema + ".fichas_campo WHERE id = ?",
                    String.class, fichaId)).isEqualTo("Alface Legada");
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM " + schema + ".historico_fichas_campo WHERE canteiro_id = 'c-01'",
                    Integer.class)).isEqualTo(1);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM " + schema + ".canteiro_responsaveis WHERE canteiro_id = 'c-01'",
                    Integer.class)).isEqualTo(1);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT largura_m FROM " + schema + ".terrenos_uep WHERE uep = 'olericultura'",
                    BigDecimal.class)).isEqualByComparingTo("32.00");
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ? AND table_name = 'uep_responsaveis'",
                    Integer.class, schema)).isZero();
        } finally {
            jdbcTemplate.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        }
    }

    @Test
    void cicloCompletoCriaAtualizaDesativaPreservandoHistoricoERelacionamentosEPermiteReusoDeCodigo() throws Exception {
        String codigo = "IT" + suffix;
        // Payload tenta forjar uep="fruticultura" e id="id-forjado" — servidor deve ignorar ambos
        String payloadCriacao = """
                {
                  "id": "id-forjado",
                  "uep": "fruticultura",
                  "codigo": "%s",
                  "nome": "Canteiro Integracao %s",
                  "tipo": "HORTALICA",
                  "setor": "Hortaliças Folhosas",
                  "posicao": { "x": 5.0, "z": 35.0, "largura": 4.0, "comprimento": 2.0, "rotacao": 0.0 }
                }
                """.formatted(codigo, suffix);

        MvcResult criadoRes = mockMvc.perform(post("/api/canteiros")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadCriacao))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.codigo").value(codigo))
                .andExpect(jsonPath("$.areaM2").value(8.0))
                .andExpect(jsonPath("$.versao").value(0))
                .andReturn();

        JsonNode criadoJson = objectMapper.readTree(criadoRes.getResponse().getContentAsString());
        String canteiroId = criadoJson.get("id").asText();
        canteirosCriados.add(canteiroId);
        assertThat(canteiroId).startsWith("c-").isNotEqualTo("id-forjado");

        // Comprova persistencia real no PostgreSQL com uep='olericultura'
        Canteiro persistido = canteiroRepository.findById(canteiroId).orElseThrow();
        assertThat(persistido.getUep()).isEqualTo("olericultura");
        assertThat(persistido.getPosX()).isEqualByComparingTo("5.00");
        assertThat(persistido.getPosZ()).isEqualByComparingTo("35.00");
        assertThat(persistido.getLarguraM()).isEqualByComparingTo("4.00");
        assertThat(persistido.getComprimentoM()).isEqualByComparingTo("2.00");

        // Rejeita criacao de item de infraestrutura via API -> 400
        String payloadInfra = """
                {
                  "codigo": "INF%s",
                  "nome": "Infra Invalida",
                  "tipo": "AGUA",
                  "posicao": { "x": 5.0, "z": 35.0, "largura": 2.0, "comprimento": 2.0, "rotacao": 0.0 }
                }
                """.formatted(suffix);
        mockMvc.perform(post("/api/canteiros")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadInfra))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));

        // Rejeita codigo duplicado ativo -> 409 CODIGO_DUPLICADO
        mockMvc.perform(post("/api/canteiros")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadCriacao))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CODIGO_DUPLICADO"));

        // Vincula aluno e cria ficha + historico reais no banco
        responsavelRepository.saveAndFlush(new CanteiroResponsavel(persistido, alunoOlericultura, (short) 1));
        canteiroService.atualizarFicha(canteiroId, new AtualizarFichaCampoDTO(
                "Turma A", "Agronomia", codigo, "Alface Crespa", "2026-12-01", null, null, null,
                null, "Composto organico", null, null, "entregue", "2026-12-02", false,
                null, null, null, null, null), professorOlericultura);

        assertThat(fichaRepository.findByCanteiroId(canteiroId)).isPresent();
        assertThat(historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc(canteiroId)).isNotEmpty();

        // Rejeita rotacao 90 graus que projeta o canteiro para fora do terreno (xMax=17.5 -> 16.0 + 2.5 = 18.5)
        String payloadForaComRotacao = """
                {
                  "codigo": "%s",
                  "nome": "Fora do Terreno Rotacionado",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 16.0, "z": 34.0, "largura": 2.0, "comprimento": 5.0, "rotacao": 1.5708 },
                  "versao": 0
                }
                """.formatted(codigo);
        mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadForaComRotacao))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));

        // Atualiza codigo, posicao, rotacao e dimensoes (nova sessao HTTP) — deve sincronizar fichas_campo.canteiro_codigo
        String codigoRenomeado = "RN" + suffix;
        String payloadAtualizacao = """
                {
                  "codigo": "%s",
                  "nome": "Canteiro Editado %s",
                  "tipo": "HORTALICA",
                  "setor": "Raízes",
                  "posicao": { "x": 6.5, "z": 34.0, "largura": 5.0, "comprimento": 2.5, "rotacao": 1.5708 },
                  "versao": 0
                }
                """.formatted(codigoRenomeado, suffix);

        mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadAtualizacao))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codigo").value(codigoRenomeado))
                .andExpect(jsonPath("$.nome").value("Canteiro Editado " + suffix))
                .andExpect(jsonPath("$.posicao.x").value(6.5))
                .andExpect(jsonPath("$.posicao.rotacao").value(1.5708))
                .andExpect(jsonPath("$.areaM2").value(12.5))
                .andExpect(jsonPath("$.versao").value(1));

        assertThat(fichaRepository.findByCanteiroId(canteiroId).orElseThrow().getCanteiroCodigo())
                .isEqualTo(codigoRenomeado);

        // Conflito de concorrencia otimista com versao obsoleta (0) -> 409 CONFLITO_VERSAO sem sobrescrever
        mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadAtualizacao))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONFLITO_VERSAO"));

        // Aluno de Olericultura consulta em nova sessao e ve o canteiro atualizado
        MvcResult listaAlunoRes = mockMvc.perform(get("/api/canteiros")
                        .with(bearer(alunoOlericultura)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode listaAluno = objectMapper.readTree(listaAlunoRes.getResponse().getContentAsString());
        List<String> idsAtivosAluno = new ArrayList<>();
        listaAluno.forEach(item -> idsAtivosAluno.add(item.get("id").asText()));
        assertThat(idsAtivosAluno).contains("c-01", canteiroId);

        // DELETE sem versao -> 400; DELETE com versao obsoleta -> 409; DELETE de infraestrutura -> 400
        mockMvc.perform(delete("/api/canteiros/{id}", canteiroId)
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));
        mockMvc.perform(delete("/api/canteiros/{id}", canteiroId)
                        .param("versao", "0")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONFLITO_VERSAO"));
        mockMvc.perform(delete("/api/canteiros/agua")
                        .param("versao", "0")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));
        assertThat(canteiroRepository.findById(canteiroId).orElseThrow().isAtivo()).isTrue();

        // Desativacao logica via DELETE com versao atual (1)
        mockMvc.perform(delete("/api/canteiros/{id}", canteiroId)
                        .param("versao", "1")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isNoContent());

        // Nao aparece mais no layout ativo e retorna 404 em operacoes diretas
        MvcResult listaPosDelete = mockMvc.perform(get("/api/canteiros")
                        .with(bearer(professorOlericultura)))
                .andExpect(status().isOk())
                .andReturn();
        List<String> idsPosDelete = new ArrayList<>();
        objectMapper.readTree(listaPosDelete.getResponse().getContentAsString())
                .forEach(item -> idsPosDelete.add(item.get("id").asText()));
        assertThat(idsPosDelete).doesNotContain(canteiroId);

        mockMvc.perform(get("/api/canteiros/{id}", canteiroId).with(bearer(professorOlericultura)))
                .andExpect(status().isNotFound());
        mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadAtualizacao))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/canteiros/{id}", canteiroId)
                        .param("versao", "2")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/canteiros/{id}/ficha", canteiroId).with(bearer(professorOlericultura)))
                .andExpect(status().isNotFound());

        // Comprova no PostgreSQL que linha, auditoria, ficha, historico e responsavel foram 100% preservados
        Canteiro desativado = canteiroRepository.findById(canteiroId).orElseThrow();
        assertThat(desativado.isAtivo()).isFalse();
        assertThat(desativado.getDesativadoEm()).isNotNull();
        assertThat(desativado.getDesativadoPor().getId()).isEqualTo(professorOlericultura.getId());
        assertThat(fichaRepository.findByCanteiroId(canteiroId))
                .isPresent().get().extracting(FichaCampo::getCultura).isEqualTo("Alface Crespa");
        assertThat(historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc(canteiroId)).isNotEmpty();
        assertThat(responsavelRepository.findByCanteiroIdOrderByOrdem(canteiroId)).hasSize(1);

        // Reuso do mesmo codigo renomeado em um novo canteiro ativo funciona gracas ao indice unico parcial
        String payloadReuso = """
                {
                  "codigo": "%s",
                  "nome": "Canteiro Reutilizado %s",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 5.0, "z": 35.0, "largura": 4.0, "comprimento": 2.0, "rotacao": 0.0 }
                }
                """.formatted(codigoRenomeado, suffix);
        MvcResult recriadoRes = mockMvc.perform(post("/api/canteiros")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadReuso))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.codigo").value(codigoRenomeado))
                .andReturn();
        String novoId = objectMapper.readTree(recriadoRes.getResponse().getContentAsString()).get("id").asText();
        canteirosCriados.add(novoId);
        assertThat(novoId).isNotEqualTo(canteiroId);
    }

    @Test
    void terrenoPersisteControlaConcorrenciaERejeitaReducaoIncompativelSemGravacaoParcial() throws Exception {
        MvcResult getRes = mockMvc.perform(get("/api/olericultura/terreno")
                        .with(bearer(professorOlericultura)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.uep").value("olericultura"))
                .andExpect(jsonPath("$.largura").value(32.0))
                .andReturn();
        long versaoInicial = objectMapper.readTree(getRes.getResponse().getContentAsString()).get("versao").asLong();

        // Tenta reduzir o terreno para 15m x 15m — deixaria os canteiros seed fora dos limites -> 400 sem persistir
        String reducaoInvalida = """
                {
                  "nomeArea": "Area Invalida",
                  "largura": 15.0,
                  "comprimento": 15.0,
                  "espacamentoGrade": 0.5,
                  "tipoFormato": "RETANGULAR",
                  "versao": %d
                }
                """.formatted(versaoInicial);
        mockMvc.perform(put("/api/olericultura/terreno")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(reducaoInvalida))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DADOS_INVALIDOS"));

        // Confirma ausencia de gravacao parcial no PostgreSQL
        TerrenoUep aposErro = terrenoRepository.findById("olericultura").orElseThrow();
        assertThat(aposErro.getNomeArea()).isEqualTo(terrenoNomeOriginal);
        assertThat(aposErro.getLarguraM()).isEqualByComparingTo(terrenoLarguraOriginal);
        assertThat(aposErro.getVersao()).isEqualTo(versaoInicial);

        // Expansao valida persiste no PostgreSQL e incrementa versao
        String expansaoValida = """
                {
                  "nomeArea": "UEP Olericultura Expandida",
                  "largura": 40.0,
                  "comprimento": 70.0,
                  "espacamentoGrade": 0.5,
                  "tipoFormato": "RETANGULAR",
                  "versao": %d
                }
                """.formatted(versaoInicial);
        mockMvc.perform(put("/api/olericultura/terreno")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(expansaoValida))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.largura").value(40.0))
                .andExpect(jsonPath("$.comprimento").value(70.0))
                .andExpect(jsonPath("$.versao").value(versaoInicial + 1));

        // Conflito de versao com versaoInicial obsoleta -> 409 CONFLITO_VERSAO
        mockMvc.perform(put("/api/olericultura/terreno")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(expansaoValida))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONFLITO_VERSAO"));
    }

    @Test
    void matrizDeSegurancaCompletaComprovaTodosOsPerfisEEliminaEnumeracaoDeIds() throws Exception {
        Canteiro canteiroFrut = canteiroRepository.saveAndFlush(
                new Canteiro("frut-it-" + suffix, "FR" + suffix, "Canteiro Fruticultura", "fruticultura"));
        canteirosCriados.add(canteiroFrut.getId());

        String payloadCriacao = """
                {
                  "codigo": "SEC%s",
                  "nome": "Teste Seguranca",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 5.0, "z": 35.0, "largura": 3.0, "comprimento": 2.0, "rotacao": 0.0 }
                }
                """.formatted(suffix);
        String payloadAtualizacao = """
                {
                  "codigo": "C01",
                  "nome": "Tentativa",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 5.0, "z": -16.5, "largura": 5.2, "comprimento": 1.6, "rotacao": 0.0 },
                  "versao": 0
                }
                """;
        String payloadTerreno = """
                {
                  "nomeArea": "Tentativa",
                  "largura": 35.0,
                  "comprimento": 65.0,
                  "espacamentoGrade": 0.5,
                  "tipoFormato": "RETANGULAR",
                  "versao": 0
                }
                """;

        // 1. Nao autenticado -> 401 Unauthorized com WWW-Authenticate: Bearer
        mockMvc.perform(get("/api/canteiros"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
        mockMvc.perform(get("/api/olericultura/terreno"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
        mockMvc.perform(post("/api/canteiros").with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payloadCriacao))
                .andExpect(status().isUnauthorized());

        // 2. Conta desabilitada apos emissao do JWT -> 401 no SecurityFilter e AccessDenied no servico
        mockMvc.perform(get("/api/canteiros")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenProfessorAntesDeDesabilitar))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
        mockMvc.perform(post("/api/canteiros")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenProfessorAntesDeDesabilitar)
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payloadCriacao))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/olericultura/terreno")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenProfessorAntesDeDesabilitar)
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payloadTerreno))
                .andExpect(status().isUnauthorized());
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> canteiroService.listar(professorDesabilitado))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);

        // 2b. Requisicao autenticada de mutacao sem token CSRF -> 403
        mockMvc.perform(post("/api/canteiros")
                        .with(bearer(professorOlericultura))
                        .contentType(MediaType.APPLICATION_JSON).content(payloadCriacao))
                .andExpect(status().isForbidden());

        // 3. ADMIN, professor Fruticultura e alunos sem acesso -> 403 em TODAS as operacoes
        String payloadResponsaveis = objectMapper.writeValueAsString(new ResponsaveisDTO(List.of(alunoOlericultura.getId())));
        for (Usuario bloqueadoTotal : List.of(admin, professorFruticultura, alunoFruticultura, alunoSemUep)) {
            mockMvc.perform(get("/api/canteiros").with(bearer(bloqueadoTotal)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/canteiros/c-01").with(bearer(bloqueadoTotal)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/canteiros/id-inexistente-999").with(bearer(bloqueadoTotal)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/olericultura/terreno").with(bearer(bloqueadoTotal)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post("/api/canteiros").with(bearer(bloqueadoTotal))
                            .with(SecurityMockMvcRequestPostProcessors.csrf())
                            .contentType(MediaType.APPLICATION_JSON).content(payloadCriacao))
                    .andExpect(status().isForbidden());
            mockMvc.perform(put("/api/canteiros/c-01").with(bearer(bloqueadoTotal))
                            .with(SecurityMockMvcRequestPostProcessors.csrf())
                            .contentType(MediaType.APPLICATION_JSON).content(payloadAtualizacao))
                    .andExpect(status().isForbidden());
            mockMvc.perform(delete("/api/canteiros/c-01").with(bearer(bloqueadoTotal))
                            .with(SecurityMockMvcRequestPostProcessors.csrf()))
                    .andExpect(status().isForbidden());
            mockMvc.perform(put("/api/olericultura/terreno").with(bearer(bloqueadoTotal))
                            .with(SecurityMockMvcRequestPostProcessors.csrf())
                            .contentType(MediaType.APPLICATION_JSON).content(payloadTerreno))
                    .andExpect(status().isForbidden());
            mockMvc.perform(put("/api/canteiros/c-01/responsaveis").with(bearer(bloqueadoTotal))
                            .with(SecurityMockMvcRequestPostProcessors.csrf())
                            .contentType(MediaType.APPLICATION_JSON).content(payloadResponsaveis))
                    .andExpect(status().isForbidden());
        }

        // 4. Aluno Olericultura -> 200 leitura (canteiros e terreno), 403 em TODAS as mutacoes
        mockMvc.perform(get("/api/canteiros").with(bearer(alunoOlericultura)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/canteiros/c-01").with(bearer(alunoOlericultura)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/olericultura/terreno").with(bearer(alunoOlericultura)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/canteiros").with(bearer(alunoOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payloadCriacao))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/canteiros/c-01").with(bearer(alunoOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payloadAtualizacao))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/canteiros/c-01").with(bearer(alunoOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/olericultura/terreno").with(bearer(alunoOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payloadTerreno))
                .andExpect(status().isForbidden());

        // 5. Manipulacao de ID: Professor Olericultura nao pode ler, editar ou desativar canteiro de Fruticultura
        mockMvc.perform(get("/api/canteiros/{id}", canteiroFrut.getId()).with(bearer(professorOlericultura)))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/canteiros/{id}", canteiroFrut.getId())
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(payloadAtualizacao))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/canteiros/{id}", canteiroFrut.getId())
                        .param("versao", "0")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/canteiros/{id}", canteiroFrut.getId())
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isForbidden());
    }

    @Test
    void qualquerProfessorAtivoDeOlericulturaEditaLayoutEAdminNaoAcessaRotasPedagogicasNemDesignacao() throws Exception {
        // GET /api/auth/me retorna perfil autoritativo sem campo responsavelUep
        MvcResult meProfA = mockMvc.perform(get("/api/auth/me").with(bearer(professorOlericultura)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.uep").value("olericultura"))
                .andReturn();
        assertThat(objectMapper.readTree(meProfA.getResponse().getContentAsString()).has("responsavelUep")).isFalse();

        MvcResult meProfB = mockMvc.perform(get("/api/auth/me").with(bearer(outroProfessorOlericultura)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.uep").value("olericultura"))
                .andReturn();
        assertThat(objectMapper.readTree(meProfB.getResponse().getContentAsString()).has("responsavelUep")).isFalse();

        // Segundo professor ativo de Olericultura consegue criar, editar, mover/rotacionar, alterar terreno e desativar
        String codigo = "P2" + suffix;
        String payloadNovoCanteiro = """
                {
                  "codigo": "%s",
                  "nome": "Canteiro Segundo Professor",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 5.0, "z": 35.0, "largura": 3.0, "comprimento": 2.0, "rotacao": 0.0 }
                }
                """.formatted(codigo);
        MvcResult criado = mockMvc.perform(post("/api/canteiros")
                        .with(bearer(outroProfessorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadNovoCanteiro))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.codigo").value(codigo))
                .andReturn();
        String canteiroId = objectMapper.readTree(criado.getResponse().getContentAsString()).get("id").asText();
        canteirosCriados.add(canteiroId);

        String payloadEdicao = """
                {
                  "codigo": "%s",
                  "nome": "Canteiro Editado Pelo Segundo Professor",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 6.5, "z": 34.0, "largura": 3.5, "comprimento": 2.0, "rotacao": 1.5708 },
                  "versao": 0
                }
                """.formatted(codigo);
        mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                        .with(bearer(outroProfessorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadEdicao))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versao").value(1))
                .andExpect(jsonPath("$.posicao.rotacao").value(1.5708));

        // Primeiro professor tambem edita o mesmo canteiro respeitando versao 1
        String payloadEdicaoProfA = """
                {
                  "codigo": "%s",
                  "nome": "Canteiro Editado Pelo Primeiro Professor",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 7.0, "z": 34.0, "largura": 3.5, "comprimento": 2.0, "rotacao": 0.0 },
                  "versao": 1
                }
                """.formatted(codigo);
        mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadEdicaoProfA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versao").value(2));

        // Segundo professor atualiza dimensoes do terreno da Olericultura
        MvcResult terrenoAtualRes = mockMvc.perform(get("/api/olericultura/terreno")
                        .with(bearer(outroProfessorOlericultura)))
                .andExpect(status().isOk())
                .andReturn();
        long versaoTerreno = objectMapper.readTree(terrenoAtualRes.getResponse().getContentAsString()).get("versao").asLong();
        String payloadTerreno = """
                {
                  "nomeArea": "UEP Olericultura Atualizada",
                  "largura": 36.0,
                  "comprimento": 64.0,
                  "espacamentoGrade": 0.5,
                  "tipoFormato": "RETANGULAR",
                  "versao": %d
                }
                """.formatted(versaoTerreno);
        mockMvc.perform(put("/api/olericultura/terreno")
                        .with(bearer(outroProfessorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadTerreno))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.largura").value(36.0));

        // Segundo professor desativa o canteiro com versao 2
        mockMvc.perform(delete("/api/canteiros/{id}", canteiroId)
                        .param("versao", "2")
                        .with(bearer(outroProfessorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf()))
                .andExpect(status().isNoContent());

        // ADMIN permanece restrito ao modulo administrativo, sem campo responsavelUep e sem acesso pedagogico
        MvcResult listaAdmin = mockMvc.perform(get("/api/admin/professores").with(bearer(admin)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode professores = objectMapper.readTree(listaAdmin.getResponse().getContentAsString());
        assertThat(professores.size()).isGreaterThanOrEqualTo(2);
        assertThat(professores.get(0).has("responsavelUep")).isFalse();

        mockMvc.perform(get("/api/canteiros").with(bearer(admin)))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/olericultura/terreno")
                        .with(bearer(admin))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadTerreno))
                .andExpect(status().isForbidden());
    }

    @Test
    void alunoVisualizaTodosCanteirosAtivosSemDadosPessoaisDeOutrosAlunos() throws Exception {
        Canteiro canteiroComAlunoA = canteiroRepository.saveAndFlush(new Canteiro(
                "priv-" + suffix, "PR" + suffix, "Canteiro Privacidade", "olericultura",
                com.gestao.uep.domain.canteiro.TipoCanteiro.HORTALICA, "Folhosas",
                new BigDecimal("5.00"), new BigDecimal("35.00"),
                new BigDecimal("3.00"), new BigDecimal("2.00"), BigDecimal.ZERO, professorOlericultura));
        canteirosCriados.add(canteiroComAlunoA.getId());
        responsavelRepository.saveAndFlush(new CanteiroResponsavel(canteiroComAlunoA, alunoOlericultura, (short) 1));

        canteiroService.atualizarFicha(canteiroComAlunoA.getId(), new AtualizarFichaCampoDTO(
                "Grupo Sigiloso", "Agro", canteiroComAlunoA.getCodigo(), "Cenoura", "2026-12-01",
                null, null, null, null, null, null, "Obs privada do aluno A", "entregue",
                "2026-12-02", false, null, null, null, null, null), professorOlericultura);

        // Aluno B (mesma UEP, nao vinculado ao canteiro) ve o canteiro na listagem e detalhe sem PII nem ficha
        MvcResult listaB = mockMvc.perform(get("/api/canteiros").with(bearer(alunoOlericulturaB)))
                .andExpect(status().isOk())
                .andReturn();
        String listaBBody = listaB.getResponse().getContentAsString();
        assertThat(listaBBody)
                .doesNotContain(alunoOlericultura.getEmail())
                .doesNotContain(alunoOlericultura.getId().toString())
                .doesNotContain("Obs privada do aluno A");
        JsonNode itemB = null;
        for (JsonNode n : objectMapper.readTree(listaBBody)) {
            if (canteiroComAlunoA.getId().equals(n.get("id").asText())) {
                itemB = n;
                break;
            }
        }
        assertThat(itemB).isNotNull();
        JsonNode canteiroListadoParaAlunoB = Objects.requireNonNull(
                itemB,
                "Canteiro criado deve constar na listagem retornada para o aluno B"
        );
        assertThat(canteiroListadoParaAlunoB.get("responsaveis")).isEmpty();

        MvcResult detalheB = mockMvc.perform(get("/api/canteiros/{id}", canteiroComAlunoA.getId()).with(bearer(alunoOlericulturaB)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.responsaveis").isEmpty())
                .andExpect(jsonPath("$.podeEditar").value(false))
                .andReturn();
        JsonNode detalheBJson = objectMapper.readTree(detalheB.getResponse().getContentAsString());
        assertThat(detalheBJson.hasNonNull("ficha")).isFalse();
        assertThat(detalheB.getResponse().getContentAsString())
                .doesNotContain(alunoOlericultura.getEmail())
                .doesNotContain(alunoOlericultura.getId().toString())
                .doesNotContain("Obs privada do aluno A");

        // Tentativas do aluno B de acessar ficha, historico, responsaveis ou editar ficha -> 403
        mockMvc.perform(get("/api/canteiros/{id}/ficha", canteiroComAlunoA.getId()).with(bearer(alunoOlericulturaB)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/canteiros/{id}/historico", canteiroComAlunoA.getId()).with(bearer(alunoOlericulturaB)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/canteiros/{id}/responsaveis", canteiroComAlunoA.getId()).with(bearer(alunoOlericulturaB)))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/canteiros/{id}/ficha", canteiroComAlunoA.getId())
                        .with(bearer(alunoOlericulturaB))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cultura\":\"Tentativa\"}"))
                .andExpect(status().isForbidden());

        // Aluno A (vinculado) ve apenas a si proprio em responsaveis e pode editar sua ficha
        mockMvc.perform(get("/api/canteiros/{id}", canteiroComAlunoA.getId()).with(bearer(alunoOlericultura)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.responsaveis.length()").value(1))
                .andExpect(jsonPath("$.responsaveis[0].id").value(alunoOlericultura.getId().toString()))
                .andExpect(jsonPath("$.podeEditar").value(true));
    }

    @Test
    void concorrenciaSimultaneaEmPutRetornaExatamenteUm200EUm409() throws Exception {
        String codigo = "CC" + suffix;
        String payloadCriacao = """
                {
                  "codigo": "%s",
                  "nome": "Canteiro Concorrencia",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 5.0, "z": 35.0, "largura": 3.0, "comprimento": 2.0, "rotacao": 0.0 }
                }
                """.formatted(codigo);
        MvcResult criado = mockMvc.perform(post("/api/canteiros")
                        .with(bearer(professorOlericultura))
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadCriacao))
                .andExpect(status().isCreated())
                .andReturn();
        String canteiroId = objectMapper.readTree(criado.getResponse().getContentAsString()).get("id").asText();
        canteirosCriados.add(canteiroId);

        String payloadA = """
                {
                  "codigo": "%s",
                  "nome": "Edicao Thread A",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 6.0, "z": 35.0, "largura": 3.0, "comprimento": 2.0, "rotacao": 0.0 },
                  "versao": 0
                }
                """.formatted(codigo);
        String payloadB = """
                {
                  "codigo": "%s",
                  "nome": "Edicao Thread B",
                  "tipo": "HORTALICA",
                  "posicao": { "x": 7.0, "z": 35.0, "largura": 3.0, "comprimento": 2.0, "rotacao": 0.0 },
                  "versao": 0
                }
                """.formatted(codigo);

        CountDownLatch prontos = new CountDownLatch(2);
        CountDownLatch iniciar = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> resA = pool.submit(() -> {
                prontos.countDown();
                iniciar.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                                .with(bearer(professorOlericultura))
                                .with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payloadA))
                        .andReturn().getResponse().getStatus();
            });
            Future<Integer> resB = pool.submit(() -> {
                prontos.countDown();
                iniciar.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(put("/api/canteiros/{id}", canteiroId)
                                .with(bearer(professorOlericultura))
                                .with(SecurityMockMvcRequestPostProcessors.csrf())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payloadB))
                        .andReturn().getResponse().getStatus();
            });
            assertThat(prontos.await(5, TimeUnit.SECONDS)).isTrue();
            iniciar.countDown();

            List<Integer> statuses = new ArrayList<>(List.of(resA.get(15, TimeUnit.SECONDS), resB.get(15, TimeUnit.SECONDS)));
            Collections.sort(statuses);
            assertThat(statuses).containsExactly(200, 409);
            assertThat(canteiroRepository.findById(canteiroId).orElseThrow().getVersao()).isEqualTo(1L);
        } finally {
            pool.shutdownNow();
        }
    }

    private Usuario criarUsuario(String prefixo, UsuarioRole role, String uep, boolean ativo) {
        Usuario u = new Usuario(
                prefixo + " " + suffix,
                prefixo.toLowerCase().replace(" ", ".") + "." + suffix.toLowerCase() + "@example.test",
                "hash-it",
                role,
                true
        );
        if (uep != null) {
            u.alterarUep(uep);
        }
        if (!ativo) {
            u.desativar();
        }
        Usuario salvo = usuarioRepository.saveAndFlush(u);
        usuariosCriados.add(salvo.getId());
        return salvo;
    }

    private RequestPostProcessor bearer(Usuario usuario) {
        String token = tokenService.gerarToken(usuario);
        return request -> {
            request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer " + token);
            return request;
        };
    }
}
