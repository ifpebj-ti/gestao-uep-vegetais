package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroDetalheDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.usuario.Usuario;
import com.gestao.uep.domain.usuario.UsuarioRepository;
import com.gestao.uep.domain.usuario.UsuarioRole;
import com.gestao.uep.domain.usuario.Uep;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class CanteiroService {

    private static final String STATUS_PENDENTE = "pendente";
    private static final String STATUS_ENTREGUE = "entregue";
    private static final String STATUS_APROVADO = "aprovado";
    private static final Set<String> STATUS_ENTREGA_ALUNO = Set.of(STATUS_PENDENTE, STATUS_ENTREGUE);
    private static final Set<String> CAMPOS_AVALIACAO_DOCENTE = Set.of(
            "statusEntrega", "dataEntrega", "vistoAssinado", "dataVisto", "parecer", "previsaoCalculadaEm"
    );

    private final CanteiroRepository canteiroRepository;
    private final CanteiroResponsavelRepository responsavelRepository;
    private final FichaCampoRepository fichaRepository;
    private final UsuarioRepository usuarioRepository;
    private final CanteiroAuthorizationService authorizationService;
    private final PrevisaoColheitaService previsaoColheitaService;
    private final FichaCampoHistoricoService historicoService;
    private final HistoricoFichaCampoRepository historicoRepository;

    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository
    ) {
        this.canteiroRepository = canteiroRepository;
        this.responsavelRepository = responsavelRepository;
        this.fichaRepository = fichaRepository;
        this.usuarioRepository = usuarioRepository;
        this.authorizationService = authorizationService;
        this.previsaoColheitaService = previsaoColheitaService;
        this.historicoService = historicoService;
        this.historicoRepository = historicoRepository;
    }

    @Transactional(readOnly = true)
    public List<CanteiroResumoDTO> listar(Usuario usuario) {
        List<Canteiro> canteiros;
        if (authorizationService.eAdmin(usuario)) {
            canteiros = canteiroRepository.findAllByOrderByCodigoAsc();
        } else if (usuario != null && usuario.getRole() == UsuarioRole.PROFESSOR
                && Uep.valida(usuario.getUep())) {
            canteiros = canteiroRepository.findAllByUepOrderByCodigoAsc(usuario.getUep());
        } else if (usuario != null && usuario.getRole() == UsuarioRole.ALUNO
                && usuario.getId() != null) {
            canteiros = canteiroRepository.findAllById(
                    responsavelRepository.findCanteiroIdsByUsuarioId(usuario.getId())
            );
            canteiros.sort(Comparator.comparing(Canteiro::getCodigo));
        } else {
            return List.of();
        }
        if (canteiros.isEmpty()) return List.of();

        List<String> canteiroIds = canteiros.stream().map(Canteiro::getId).toList();
        Map<String, FichaCampo> fichas = fichaRepository.findAllByCanteiroIdIn(canteiroIds).stream()
                .collect(Collectors.toMap(ficha -> ficha.getCanteiro().getId(), ficha -> ficha));
        Map<String, List<AlunoResumoDTO>> responsaveis = responsavelRepository
                .findAllByCanteiroIdsWithUsuarios(canteiroIds).stream()
                .collect(Collectors.groupingBy(
                        vinculo -> vinculo.getCanteiro().getId(),
                        Collectors.mapping(vinculo -> AlunoResumoDTO.from(vinculo.getUsuario()), Collectors.toList())
                ));
        LocalDate hoje = LocalDate.now();
        return canteiros.stream()
                .map(canteiro -> CanteiroResumoDTO.from(
                        canteiro,
                        fichas.get(canteiro.getId()),
                        responsaveis.getOrDefault(canteiro.getId(), List.of()),
                        hoje
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public CanteiroDetalheDTO buscarDetalhe(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return CanteiroDetalheDTO.from(
                canteiro,
                responsaveis(id).stream().map(AlunoResumoDTO::from).toList(),
                fichaAtual(canteiro),
                authorizationService.podeEditar(canteiro, usuario)
        );
    }

    @Transactional(readOnly = true)
    public FichaCampoDTO buscarFicha(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return fichaAtual(canteiro);
    }

    @Transactional(readOnly = true)
    public List<HistoricoFichaCampoDTO> buscarHistorico(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc(id).stream()
                .map(HistoricoFichaCampoDTO::from)
                .toList();
    }

    @Transactional
    public FichaCampoDTO atualizarFicha(String id, AtualizarFichaCampoDTO dados, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirEdicao(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroId(id).orElseGet(() -> new FichaCampo(canteiro));
        boolean aluno = usuario != null && usuario.getRole() == UsuarioRole.ALUNO;
        String statusAnterior = normalizarStatusEntrega(ficha.getStatusEntrega());
        String statusInformado = normalizarStatusEntrega(dados.statusEntrega());
        if (aluno) {
            exigirAvaliacaoDocenteIntocada(ficha, dados, statusAnterior, statusInformado);
        }
        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setGrupo(dados.grupo());
        if (dados.turma() != null) {
            ficha.setTurma(dados.turma().isBlank() ? null : dados.turma().trim());
        }
        ficha.setCanteiroCodigo(valorOuPadrao(dados.canteiroCodigo(), canteiro.getCodigo()));
        ficha.setCultura(dados.cultura());
        ficha.setDataPlantio(dados.dataPlantio());
        ficha.setEspacamento(dados.espacamento());
        ficha.setPlantasPorCanteiro(dados.plantasPorCanteiro());
        ficha.setPrevisaoColheita(dados.previsaoColheita());
        ficha.setAdubacao(dados.adubacao());
        ficha.setControlePragas(dados.controlePragas());
        ficha.setLimpaCapina(dados.limpaCapina());
        ficha.setObs(dados.obs());
        if (!aluno) {
            ficha.setDataEntrega(dados.dataEntrega());
        }
        previsaoColheitaService.aplicar(ficha, dados, usuario);

        if (aluno) {
            boolean conteudoAlterado = conteudoFoiAlterado(snapshot, historicoService.snapshot(ficha));
            boolean statusReaberto = STATUS_APROVADO.equals(statusAnterior)
                    && statusInformado != null
                    && !STATUS_APROVADO.equals(statusInformado);
            if (STATUS_APROVADO.equals(statusAnterior) && (conteudoAlterado || statusReaberto)) {
                // A ficha foi modificada após o visto: invalida a avaliação anterior no servidor.
                ficha.setStatusEntrega(STATUS_ENTREGUE);
                ficha.setVistoAssinado(false);
                ficha.setDataVisto(null);
                ficha.setParecer(null);
            } else if (statusInformado != null) {
                ficha.setStatusEntrega(statusInformado);
            }
            // Os campos de aprovação são preservados; o aluno não pode conceder,
            // editar ou remover o visto/parecer do professor via payload.
        } else {
            ficha.setStatusEntrega(valorOuPadrao(dados.statusEntrega(), STATUS_PENDENTE));
            ficha.setVistoAssinado(Boolean.TRUE.equals(dados.vistoAssinado()));
            ficha.setDataVisto(dados.dataVisto());
            ficha.setParecer(dados.parecer());
        }
        ficha.setUpdatedAt(Instant.now());
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return FichaCampoDTO.from(ficha);
    }

    private void exigirAvaliacaoDocenteIntocada(
            FichaCampo ficha,
            AtualizarFichaCampoDTO dados,
            String statusAnterior,
            String statusInformado
    ) {
        boolean mantemAprovacaoExistente = STATUS_APROVADO.equals(statusInformado)
                && STATUS_APROVADO.equals(statusAnterior);
        boolean statusInvalidoParaAluno = statusInformado != null
                && !STATUS_ENTREGA_ALUNO.contains(statusInformado)
                && !mantemAprovacaoExistente;
        boolean tentaAlterarDataEntrega = dados.dataEntrega() != null
                && !Objects.equals(dados.dataEntrega(), ficha.getDataEntrega());
        boolean tentaAlterarAssinatura = dados.vistoAssinado() != null
                && dados.vistoAssinado() != ficha.isVistoAssinado();
        boolean tentaAlterarDataVisto = dados.dataVisto() != null
                && !Objects.equals(dados.dataVisto(), ficha.getDataVisto());
        boolean tentaAlterarParecer = dados.parecer() != null
                && !Objects.equals(dados.parecer(), ficha.getParecer());
        if (statusInvalidoParaAluno || tentaAlterarDataEntrega || tentaAlterarAssinatura
                || tentaAlterarDataVisto || tentaAlterarParecer) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "O payload altera a data de entrega ou campos de avaliação fora das permissões do aluno");
        }
    }

    private String normalizarStatusEntrega(String status) {
        if (status == null) {
            return null;
        }
        return status.trim().toLowerCase(Locale.ROOT);
    }

    private boolean conteudoFoiAlterado(Map<String, Object> anterior, Map<String, Object> atual) {
        return anterior.entrySet().stream()
                .filter(entry -> !CAMPOS_AVALIACAO_DOCENTE.contains(entry.getKey()))
                .anyMatch(entry -> !mesmoValor(entry.getValue(), atual.get(entry.getKey())));
    }

    private boolean mesmoValor(Object anterior, Object atual) {
        if (anterior instanceof BigDecimal anteriorDecimal && atual instanceof BigDecimal atualDecimal) {
            return anteriorDecimal.compareTo(atualDecimal) == 0;
        }
        return Objects.equals(anterior, atual);
    }

    @Transactional(readOnly = true)
    public List<Usuario> responsaveis(String id) {
        buscar(id);
        return responsavelRepository.findByCanteiroIdOrderByOrdem(id).stream()
                .map(CanteiroResponsavel::getUsuario)
                .toList();
    }

    @Transactional
    public List<Usuario> substituirResponsaveis(String id, ResponsaveisDTO dados, Usuario professor) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirAdministracao(canteiro, professor);

        List<UUID> alunoIds = dados == null || dados.alunoIds() == null
                ? List.of()
                : dados.alunoIds();
        if (alunoIds.size() > 3
                || alunoIds.stream().anyMatch(java.util.Objects::isNull)
                || alunoIds.stream().distinct().count() != alunoIds.size()) {
            throw new IllegalArgumentException("Um canteiro deve possuir de zero a tres alunos sem duplicidade");
        }

        List<UUID> idsOrdenados = alunoIds.stream().sorted().toList();
        Map<UUID, Usuario> alunosBloqueados = idsOrdenados.isEmpty()
                ? Map.of()
                : usuarioRepository.findAllByIdInForUpdate(idsOrdenados).stream()
                        .collect(Collectors.toMap(Usuario::getId, aluno -> aluno));

        List<Usuario> alunos = new ArrayList<>();
        for (UUID alunoId : alunoIds) {
            Usuario aluno = alunosBloqueados.get(alunoId);
            if (aluno == null) {
                throw new IllegalArgumentException("Aluno nao encontrado: " + alunoId);
            }
            if (aluno.getRole() != UsuarioRole.ALUNO) {
                throw new IllegalArgumentException("Somente usuarios com papel ALUNO podem ser responsaveis");
            }
            if (!authorizationService.podeVincularAluno(canteiro, aluno, professor)) {
                throw new org.springframework.security.access.AccessDeniedException(
                        "Aluno fora do escopo da UEP do canteiro");
            }
            alunos.add(aluno);
        }

        responsavelRepository.deleteByCanteiroId(id);
        // Garante que os vínculos antigos sejam removidos antes de inserir
        // novamente os responsáveis, respeitando a restrição única do banco.
        responsavelRepository.flush();
        for (short ordem = 1; ordem <= alunos.size(); ordem++) {
            responsavelRepository.save(new CanteiroResponsavel(canteiro, alunos.get(ordem - 1), ordem));
        }
        return alunos;
    }

    @Transactional(readOnly = true)
    public List<AlunoResumoDTO> listarAlunos(Usuario professor) {
        authorizationService.exigirProfessor(professor);
        List<Usuario> alunos = authorizationService.eAdmin(professor)
                ? usuarioRepository.findAllByRoleOrderByNome(UsuarioRole.ALUNO)
                : !Uep.valida(professor.getUep())
                ? List.of()
                : usuarioRepository.findAllDisponiveisParaUep(UsuarioRole.ALUNO, professor.getUep());
        return alunos.stream()
                .map(AlunoResumoDTO::from)
                .toList();
    }

    private Canteiro buscar(String id) {
        return canteiroRepository.findById(id).orElseThrow(() -> new CanteiroNotFoundException(id));
    }

    private FichaCampoDTO fichaAtual(Canteiro canteiro) {
        return fichaRepository.findByCanteiroId(canteiro.getId())
                .map(FichaCampoDTO::from)
                .orElseGet(() -> new FichaCampoDTO(
                        canteiro.getId(),
                        null,
                        null,
                        canteiro.getCodigo(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        "pendente",
                        null,
                        false,
                        null,
                        null,
                        null,
                        null,
                        false,
                        null,
                        null,
                        null,
                        null
                ));
    }

    private String valorOuPadrao(String valor, String padrao) {
        return valor == null || valor.isBlank() ? padrao : valor;
    }
}
