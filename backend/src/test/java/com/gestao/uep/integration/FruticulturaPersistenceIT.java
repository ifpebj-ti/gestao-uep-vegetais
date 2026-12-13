package com.gestao.uep.integration;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.TerrenoUep;
import com.gestao.uep.domain.canteiro.TerrenoUepRepository;
import com.gestao.uep.domain.canteiro.TipoFormatoTerreno;
import com.gestao.uep.domain.canteiro.dto.AtualizarTerrenoUepDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.fruticultura.CategoriaEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EquipamentoPomarRepository;
import com.gestao.uep.domain.fruticultura.EstadoEquipamentoPomar;
import com.gestao.uep.domain.fruticultura.EstadoPlantaPomar;
import com.gestao.uep.domain.fruticultura.PlantaPomar;
import com.gestao.uep.domain.fruticultura.PlantaPomarRepository;
import com.gestao.uep.domain.fruticultura.QuadraPomar;
import com.gestao.uep.domain.fruticultura.QuadraPomarRepository;
import com.gestao.uep.domain.fruticultura.SituacaoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoFruteira;
import com.gestao.uep.domain.fruticultura.TipoManejoPomar;
import com.gestao.uep.domain.fruticultura.TipoQuadraPomar;
import com.gestao.uep.domain.fruticultura.dto.EquipamentoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.ManejoPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.PlantaPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarInputDTO;
import com.gestao.uep.domain.fruticultura.dto.QuadraPomarResponsaveisDTO;
import com.gestao.uep.domain.turma.dto.CriarTurmaDTO;
import com.gestao.uep.domain.turma.dto.EntrarTurmaDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.services.CanteiroService;
import com.gestao.uep.services.FruticulturaConflictException;
import com.gestao.uep.services.FruticulturaService;
import com.gestao.uep.services.ModeloCultivoService;
import com.gestao.uep.services.TurmaService;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.ActiveProfiles;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("integration")
class FruticulturaPersistenceIT {

    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private DataSource dataSource;
    @Autowired private FruticulturaService fruticulturaService;
    @Autowired private CanteiroService canteiroService;
    @Autowired private TurmaService turmaService;
    @Autowired private ModeloCultivoService modeloCultivoService;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private CanteiroRepository canteiroRepository;
    @Autowired private QuadraPomarRepository quadraRepository;
    @Autowired private PlantaPomarRepository plantaRepository;
    @Autowired private EquipamentoPomarRepository equipamentoRepository;
    @Autowired private TerrenoUepRepository terrenoRepository;

    @Test
    void aplicaMigrationsV16eV17EImportaBootstrapComConstraintsEIndices() {
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version IN ('15','16','17','29') AND success = TRUE",
                Integer.class
        )).isEqualTo(4);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT largura_m FROM terrenos_uep WHERE uep = 'fruticultura'",
                BigDecimal.class
        )).isEqualByComparingTo("160.00");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT comprimento_m FROM terrenos_uep WHERE uep = 'fruticultura'",
                BigDecimal.class
        )).isEqualByComparingTo("135.00");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM quadras_pomar WHERE ativo = TRUE",
                Integer.class
        )).isGreaterThanOrEqualTo(14);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM equipamentos_pomar WHERE ativo = TRUE",
                Integer.class
        )).isGreaterThanOrEqualTo(10);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'quadras_pomar' "
                        + "AND indexname = 'uk_quadras_pomar_codigo_ativo'",
                Integer.class
        )).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'plantas_pomar' "
                        + "AND indexname = 'uk_plantas_pomar_quadra_posicao_ativa'",
                Integer.class
        )).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'manejos_pomar' "
                        + "AND indexname = 'idx_manejo_pomar_planta'",
                Integer.class
        )).isEqualTo(1);
    }

    @Test
    void executaUpgradeDeBancoExistenteNaV15AteV17PreservandoDadosExistentes() {
        String schema = "it_upgrade_v15_frut";
        jdbcTemplate.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        jdbcTemplate.execute("CREATE SCHEMA " + schema);
        try {
            Flyway ateV15 = Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .locations("classpath:db/migration")
                    .target("15")
                    .load();
            ateV15.migrate();

            jdbcTemplate.update(
                    "INSERT INTO " + schema + ".canteiros (id, codigo, nome, uep) VALUES ('c-pre-v16', 'PRE1', 'Pre V16', 'olericultura')");

            Flyway ateUltima = Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .locations("classpath:db/migration")
                    .load();
            ateUltima.migrate();

            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM " + schema + ".canteiros WHERE id = 'c-pre-v16'", Integer.class
            )).isEqualTo(1);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM " + schema + ".quadras_pomar WHERE ativo = TRUE", Integer.class
            )).isEqualTo(14);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM " + schema + ".equipamentos_pomar WHERE ativo = TRUE", Integer.class
            )).isEqualTo(10);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT largura_m FROM " + schema + ".terrenos_uep WHERE uep = 'fruticultura'", BigDecimal.class
            )).isEqualByComparingTo("160.00");
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT comprimento_m FROM " + schema + ".terrenos_uep WHERE uep = 'fruticultura'", BigDecimal.class
            )).isEqualByComparingTo("135.00");
        } finally {
            jdbcTemplate.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        }
    }

    @Test
    void exercitaCrudJpaConcorrenciaOtimistaSoftDeleteEIntegridadeEmPostgres() {
        Usuario profFrut = salvarUsuario("Prof IT Frut", "prof.it.frut@belojardim.ifpe.edu.br",
                UsuarioRole.PROFESSOR, "fruticultura");
        String sufixo = UUID.randomUUID().toString().substring(0, 8);
        String codigoQuadra = "ITQ-" + sufixo.toUpperCase();
        String canteiroIdCross = "it-oler-cross-" + sufixo;
        String canteiroCodigoCross = "OL" + sufixo.substring(0, 6).toUpperCase();

        Usuario profOler = salvarUsuario("Prof IT Oler", "prof.it.oler@belojardim.ifpe.edu.br",
                UsuarioRole.PROFESSOR, "olericultura");
        Usuario alunoA = salvarUsuario("Aluno A", "aluno.a." + sufixo + "@discente.ifpe.edu.br", UsuarioRole.ALUNO, null);
        Usuario alunoB = salvarUsuario("Aluno B", "aluno.b." + sufixo + "@discente.ifpe.edu.br", UsuarioRole.ALUNO, null);

        // 1. Criacao com passoX=0 quando colunas=1 (compatibilidade PR #227)
        QuadraPomarInputDTO novaQuadra = new QuadraPomarInputDTO(
                codigoQuadra, "Quadra Integracao", TipoQuadraPomar.FRUTEIRA, TipoFruteira.GOIABA,
                List.of("Goiaba", "Acerola"), 10, 20, 3, 2,
                new BigDecimal("15.500"), new BigDecimal("16.000"),
                new BigDecimal("20.000"), new BigDecimal("20.000"), BigDecimal.ZERO, null
        );
        var quadraCriada = fruticulturaService.criarQuadra(novaQuadra, profFrut);
        long versaoInicial = quadraCriada.versao();
        assertThat(versaoInicial).isGreaterThanOrEqualTo(0L);
        assertThat(quadraCriada.culturas()).containsExactly("Goiaba", "Acerola");

        // 2. Atualizacao incrementa versao e rejeita versao antiga (409)
        QuadraPomarInputDTO atualizacao = new QuadraPomarInputDTO(
                codigoQuadra, "Quadra Integracao v1", TipoQuadraPomar.FRUTEIRA, TipoFruteira.GOIABA,
                List.of("Goiaba"), 12, 22, 3, 2,
                new BigDecimal("15.500"), new BigDecimal("16.000"),
                new BigDecimal("20.000"), new BigDecimal("20.000"), new BigDecimal("2.500"), versaoInicial
        );
        var quadraV1 = fruticulturaService.atualizarQuadra(quadraCriada.id(), atualizacao, profFrut);
        assertThat(quadraV1.versao()).isGreaterThan(versaoInicial);

        assertThatThrownBy(() -> fruticulturaService.atualizarQuadra(quadraCriada.id(), atualizacao, profFrut))
                .isInstanceOf(FruticulturaConflictException.class)
                .extracting(ex -> ((FruticulturaConflictException) ex).getCodigo())
                .isEqualTo(FruticulturaConflictException.CODIGO_CONFLITO_VERSAO);

        // 3. Concorrencia otimista real no PostgreSQL via @Version do Hibernate
        QuadraPomar copia1 = quadraRepository.findAtivaComCulturasById(quadraCriada.id()).orElseThrow();
        QuadraPomar copia2 = quadraRepository.findAtivaComCulturasById(quadraCriada.id()).orElseThrow();
        copia1.atualizar(codigoQuadra, "Concorrente 1", TipoQuadraPomar.FRUTEIRA, TipoFruteira.GOIABA,
                List.of("Goiaba"), 12, 22, 3, 2, new BigDecimal("15.500"), new BigDecimal("16.000"),
                new BigDecimal("20.000"), new BigDecimal("20.000"), BigDecimal.ZERO, profFrut);
        quadraRepository.saveAndFlush(copia1);

        copia2.atualizar(codigoQuadra, "Concorrente 2", TipoQuadraPomar.FRUTEIRA, TipoFruteira.GOIABA,
                List.of("Goiaba"), 12, 22, 3, 2, new BigDecimal("15.500"), new BigDecimal("16.000"),
                new BigDecimal("20.000"), new BigDecimal("20.000"), BigDecimal.ZERO, profFrut);
        assertThatThrownBy(() -> quadraRepository.saveAndFlush(copia2))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);

        // 4. Plantas: CRUD, colisao de posicao, @Version e manejo
        var planta = fruticulturaService.criarPlanta(
                quadraCriada.id(),
                new PlantaPomarInputDTO("P-IT1", "Goiaba", 1, 1, EstadoPlantaPomar.ATIVA, null),
                profFrut
        );
        assertThat(planta.versao()).isEqualTo(0L);

        assertThatThrownBy(() -> fruticulturaService.criarPlanta(
                quadraCriada.id(),
                new PlantaPomarInputDTO("P-IT2", "Goiaba", 1, 1, EstadoPlantaPomar.ATIVA, null),
                profFrut
        )).isInstanceOf(FruticulturaConflictException.class)
                .extracting(ex -> ((FruticulturaConflictException) ex).getCodigo())
                .isEqualTo(FruticulturaConflictException.CODIGO_POSICAO_OCUPADA);

        var plantaV1 = fruticulturaService.atualizarPlanta(
                planta.id(),
                new PlantaPomarInputDTO("P-IT1", "Goiaba Paluma", 2, 1, EstadoPlantaPomar.ATIVA, 0L),
                profFrut
        );
        assertThat(plantaV1.versao()).isEqualTo(1L);

        PlantaPomar pCopia1 = plantaRepository.findByIdWithQuadra(planta.id()).orElseThrow();
        PlantaPomar pCopia2 = plantaRepository.findByIdWithQuadra(planta.id()).orElseThrow();
        pCopia1.atualizar("P-IT1", "Paluma A", 2, 1, EstadoPlantaPomar.ATIVA);
        plantaRepository.saveAndFlush(pCopia1);
        pCopia2.atualizar("P-IT1", "Paluma B", 2, 1, EstadoPlantaPomar.ATIVA);
        assertThatThrownBy(() -> plantaRepository.saveAndFlush(pCopia2))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);

        var manejo = fruticulturaService.criarManejo(
                quadraCriada.id(),
                new ManejoPomarInputDTO(planta.id(), TipoManejoPomar.PODA, "Poda de formacao",
                        Instant.now(), SituacaoManejoPomar.CONCLUIDO),
                profFrut
        );
        assertThat(manejo.responsavelNome()).isEqualTo("Prof IT Frut");
        assertThat(fruticulturaService.listarManejos(quadraCriada.id(), profFrut)).hasSize(1);

        // 5. Vinculos de aluno sem UEP + privacidade + bloqueio cross-UEP
        var responsaveis = fruticulturaService.substituirResponsaveis(
                quadraCriada.id(),
                new QuadraPomarResponsaveisDTO(List.of(alunoA.getId(), alunoB.getId())),
                profFrut
        );
        assertThat(responsaveis).hasSize(2);

        // Aluno A enxerga todo o mapa, mas recebe vinculo apenas na sua quadra (privacidade) e nao acessa equipamentos
        var quadrasDoAlunoA = fruticulturaService.listarQuadras(alunoA);
        assertThat(quadrasDoAlunoA).hasSizeGreaterThan(1);
        assertThat(quadrasDoAlunoA).filteredOn(q -> q.id().equals(quadraCriada.id())).singleElement().satisfies(q -> {
            assertThat(q.responsaveis()).extracting(r -> r.id()).containsExactly(alunoA.getId());
        });
        assertThat(quadrasDoAlunoA).filteredOn(q -> !q.id().equals(quadraCriada.id()))
                .allSatisfy(q -> {
                    assertThat(q.responsaveis()).isEmpty();
                    assertThat(q.plantas()).isEmpty();
                });
        assertThatThrownBy(() -> fruticulturaService.listarEquipamentos(alunoA))
                .isInstanceOf(AccessDeniedException.class);

        // Aluno A vinculado pode registrar manejo na propria quadra, mas nao em outra quadra
        var manejoAluno = fruticulturaService.criarManejo(
                quadraCriada.id(),
                new ManejoPomarInputDTO(null, TipoManejoPomar.IRRIGACAO, "Irrigacao registrada pelo aluno",
                        Instant.now(), SituacaoManejoPomar.CONCLUIDO),
                alunoA
        );
        assertThat(manejoAluno.responsavelId()).isEqualTo(alunoA.getId());
        // Aluno B (mesma quadra) nao pode remover manejo criado por Aluno A; Aluno A pode remover o proprio
        assertThatThrownBy(() -> fruticulturaService.removerManejo(manejoAluno.id(), alunoB))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> fruticulturaService.removerManejo(manejo.id(), alunoA))
                .isInstanceOf(AccessDeniedException.class);
        fruticulturaService.removerManejo(manejoAluno.id(), alunoA);
        assertThat(fruticulturaService.listarManejos(quadraCriada.id(), alunoA)).hasSize(1);

        assertThatThrownBy(() -> fruticulturaService.criarManejo(
                "banana",
                new ManejoPomarInputDTO(null, TipoManejoPomar.PODA, "Nao autorizado",
                        Instant.now(), SituacaoManejoPomar.CONCLUIDO),
                alunoA
        )).isInstanceOf(AccessDeniedException.class);

        // Aluno matriculado em turma de Fruticultura (sem quadra vinculada) recebe lista vazia e modelos de Fruticultura
        Usuario alunoTurma = salvarUsuario("Aluno Turma Frut", "aluno.turma." + sufixo + "@discente.ifpe.edu.br",
                UsuarioRole.ALUNO, null);
        var turmaFrut = turmaService.criar(profFrut, new CriarTurmaDTO("Fruticultura IT " + sufixo, "2026.2"));
        turmaService.entrar(alunoTurma, new EntrarTurmaDTO(turmaFrut.codigo()));
        assertThat(fruticulturaService.listarQuadras(alunoTurma))
                .isNotEmpty()
                .allSatisfy(q -> {
                    assertThat(q.responsaveis()).isEmpty();
                    assertThat(q.plantas()).isEmpty();
                });
        assertThat(modeloCultivoService.listarAtivos(alunoTurma))
                .allSatisfy(m -> assertThat(m.uep()).isEqualTo("fruticultura"));
        assertThatThrownBy(() -> fruticulturaService.buscarQuadra(quadraCriada.id(), alunoTurma))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> fruticulturaService.criarManejo(
                quadraCriada.id(),
                new ManejoPomarInputDTO(null, TipoManejoPomar.PODA, "Sem vinculo",
                        Instant.now(), SituacaoManejoPomar.CONCLUIDO),
                alunoTurma
        )).isInstanceOf(AccessDeniedException.class);

        // Bloqueio cross-UEP: Aluno A (vinculado a Fruticultura) nao pode ser vinculado a Olericultura
        // nem ingressar em turma de Olericultura
        var turmaOler = turmaService.criar(profOler, new CriarTurmaDTO("Olericultura IT " + sufixo, "2026.2"));
        assertThatThrownBy(() -> turmaService.entrar(alunoA, new EntrarTurmaDTO(turmaOler.codigo())))
                .isInstanceOf(AccessDeniedException.class);

        Canteiro canteiroOler = canteiroRepository.saveAndFlush(
                new Canteiro(canteiroIdCross, canteiroCodigoCross, "Canteiro Cross", "olericultura"));
        assertThatThrownBy(() -> canteiroService.substituirResponsaveis(
                canteiroOler.getId(), new ResponsaveisDTO(List.of(alunoA.getId()), 0L, false), profOler))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(usuarioRepository.findAllDisponiveisParaUep(UsuarioRole.ALUNO, "olericultura"))
                .extracting(Usuario::getId)
                .doesNotContain(alunoA.getId());

        // 6. Soft-delete de quadra libera reutilizacao do mesmo codigo
        fruticulturaService.removerQuadra(quadraCriada.id(), profFrut);
        var reutilizada = fruticulturaService.criarQuadra(novaQuadra, profFrut);
        assertThat(reutilizada.codigo()).isEqualTo(codigoQuadra);
        assertThat(reutilizada.id()).isNotEqualTo(quadraCriada.id());

        // 7. Equipamento: CRUD, @Version e soft-delete
        var equip = fruticulturaService.criarEquipamento(
                new EquipamentoPomarInputDTO("Pulverizador IT", CategoriaEquipamentoPomar.FERRAMENTA,
                        5, 4, "unidades", EstadoEquipamentoPomar.BOM, "Bancada IT", LocalDate.of(2026, 11, 1), null),
                profFrut
        );
        EquipamentoPomar eCopia1 = equipamentoRepository.findById(equip.id()).orElseThrow();
        EquipamentoPomar eCopia2 = equipamentoRepository.findById(equip.id()).orElseThrow();
        eCopia1.atualizar("Pulverizador IT A", CategoriaEquipamentoPomar.FERRAMENTA, 5, 3,
                "unidades", EstadoEquipamentoPomar.BOM, "Bancada IT", null, profFrut);
        equipamentoRepository.saveAndFlush(eCopia1);
        eCopia2.atualizar("Pulverizador IT B", CategoriaEquipamentoPomar.FERRAMENTA, 5, 2,
                "unidades", EstadoEquipamentoPomar.BOM, "Bancada IT", null, profFrut);
        assertThatThrownBy(() -> equipamentoRepository.saveAndFlush(eCopia2))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);

        fruticulturaService.removerEquipamento(equip.id(), profFrut);
        assertThat(equipamentoRepository.findById(equip.id()).orElseThrow().isAtivo()).isFalse();

        // 8. Integridade CHECK no PostgreSQL real
        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO quadras_pomar (id, codigo, nome, uep, tipo, tipo_fruteira, origem_x_px, origem_y_px, "
                        + "colunas, linhas, passo_x_px, passo_y_px, largura_px, altura_px, rotacao_graus) "
                        + "VALUES ('it-ck-fail', 'CKF', 'Fail', 'olericultura', 'FRUTEIRA', 'GOIABA', 0, 0, 2, 2, 1, 1, 1, 1, 0)"
        )).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void terrenoFruticulturaPersisteValidaQuadrasAtivasComRotacaoEControlaConcorrenciaNoPostgres() {
        Usuario profFrut = salvarUsuario("Prof IT Terreno Frut", "prof.it.terreno.frut@belojardim.ifpe.edu.br",
                UsuarioRole.PROFESSOR, "fruticultura");
        TerrenoUep original = terrenoRepository.findById("fruticultura").orElseThrow();
        String nomeOriginal = original.getNomeArea();
        BigDecimal larguraOriginal = original.getLarguraM();
        BigDecimal comprimentoOriginal = original.getComprimentoM();

        try {
            var atual = fruticulturaService.buscarTerreno(profFrut);
            assertThat(atual.largura()).isEqualByComparingTo("160.00");
            assertThat(atual.comprimento()).isEqualByComparingTo("135.00");

            // Reducao que deixaria quadras ativas (ex: Coco em ~148.2m / Pitaya 4 em ~118.2m) fora do terreno -> erro sem persistir
            AtualizarTerrenoUepDTO reducaoInvalida = new AtualizarTerrenoUepDTO(
                    "Area Pequena Invalida",
                    new BigDecimal("100.00"),
                    new BigDecimal("90.00"),
                    new BigDecimal("1.00"),
                    TipoFormatoTerreno.RETANGULAR,
                    atual.versao()
            );
            assertThatThrownBy(() -> fruticulturaService.atualizarTerreno(reducaoInvalida, profFrut))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("excede os novos limites fisicos do terreno");

            TerrenoUep aposErro = terrenoRepository.findById("fruticultura").orElseThrow();
            assertThat(aposErro.getNomeArea()).isEqualTo(nomeOriginal);
            assertThat(aposErro.getLarguraM()).isEqualByComparingTo(larguraOriginal);
            assertThat(aposErro.getVersao()).isEqualTo(atual.versao());

            // Expansao valida persiste no PostgreSQL e sobrevive a nova leitura
            AtualizarTerrenoUepDTO expansaoValida = new AtualizarTerrenoUepDTO(
                    "Pomar Expandido Postgres",
                    new BigDecimal("180.00"),
                    new BigDecimal("150.00"),
                    new BigDecimal("1.00"),
                    TipoFormatoTerreno.RETANGULAR,
                    atual.versao()
            );
            var atualizado = fruticulturaService.atualizarTerreno(expansaoValida, profFrut);
            assertThat(atualizado.versao()).isEqualTo(atual.versao() + 1);

            var recarregado = fruticulturaService.buscarTerreno(profFrut);
            assertThat(recarregado.nomeArea()).isEqualTo("Pomar Expandido Postgres");
            assertThat(recarregado.largura()).isEqualByComparingTo("180.00");
            assertThat(recarregado.comprimento()).isEqualByComparingTo("150.00");

            // Versao obsoleta -> 409 CONFLITO_VERSAO
            assertThatThrownBy(() -> fruticulturaService.atualizarTerreno(expansaoValida, profFrut))
                    .isInstanceOf(FruticulturaConflictException.class)
                    .extracting(ex -> ((FruticulturaConflictException) ex).getCodigo())
                    .isEqualTo(FruticulturaConflictException.CODIGO_CONFLITO_VERSAO);
        } finally {
            jdbcTemplate.update(
                    "UPDATE terrenos_uep SET nome_area = ?, largura_m = ?, comprimento_m = ?, atualizado_por = NULL WHERE uep = 'fruticultura'",
                    nomeOriginal, larguraOriginal, comprimentoOriginal
            );
        }
    }

    private Usuario salvarUsuario(String nome, String email, UsuarioRole role, String uep) {
        Usuario existente = usuarioRepository.findByEmail(email);
        if (existente != null) {
            return existente;
        }
        Usuario usuario = new Usuario(nome, email, "$2a$10$hashIntegracao", role, true);
        if (uep != null) {
            usuario.alterarUep(uep);
        }
        return usuarioRepository.saveAndFlush(usuario);
    }
}
