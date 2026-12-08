package com.gestao.uep.services;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.canteiro.CanteiroRepository;
import com.gestao.uep.domain.canteiro.CanteiroResponsavel;
import com.gestao.uep.domain.canteiro.CanteiroResponsavelRepository;
import com.gestao.uep.domain.canteiro.FichaCampo;
import com.gestao.uep.domain.canteiro.StatusFichaCampo;
import com.gestao.uep.domain.canteiro.FichaCampoRepository;
import com.gestao.uep.domain.canteiro.HistoricoFichaCampoRepository;
import com.gestao.uep.domain.canteiro.dto.AlunoResumoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroDetalheDTO;
import com.gestao.uep.domain.canteiro.dto.CanteiroResumoDTO;
import com.gestao.uep.domain.canteiro.dto.FichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.HistoricoFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisDTO;
import com.gestao.uep.domain.canteiro.dto.ResponsaveisRespostaDTO;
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
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class CanteiroService {

    private static final Set<String> CAMPOS_AVALIACAO_DOCENTE = Set.of(
            "statusEntrega", "dataEntrega", "vistoAssinado", "dataVisto", "parecer", "previsaoCalculadaEm",
            "responsaveis"
    );

    private final CanteiroRepository canteiroRepository;
    private final CanteiroResponsavelRepository responsavelRepository;
    private final FichaCampoRepository fichaRepository;
    private final UsuarioRepository usuarioRepository;
    private final CanteiroAuthorizationService authorizationService;
    private final PrevisaoColheitaService previsaoColheitaService;
    private final FichaCampoHistoricoService historicoService;
    private final HistoricoFichaCampoRepository historicoRepository;
    private final AuditoriaService auditoria;

    public CanteiroService(
            CanteiroRepository canteiroRepository,
            CanteiroResponsavelRepository responsavelRepository,
            FichaCampoRepository fichaRepository,
            UsuarioRepository usuarioRepository,
            CanteiroAuthorizationService authorizationService,
            PrevisaoColheitaService previsaoColheitaService,
            FichaCampoHistoricoService historicoService,
            HistoricoFichaCampoRepository historicoRepository,
            AuditoriaService auditoria
    ) {
        this.canteiroRepository = canteiroRepository;
        this.responsavelRepository = responsavelRepository;
        this.fichaRepository = fichaRepository;
        this.usuarioRepository = usuarioRepository;
        this.authorizationService = authorizationService;
        this.previsaoColheitaService = previsaoColheitaService;
        this.historicoService = historicoService;
        this.historicoRepository = historicoRepository;
        this.auditoria = auditoria;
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
        return fichaRepository.findByCanteiroId(canteiro.getId())
                .map(ficha -> FichaCampoDTO.from(ficha, podeAprovar(canteiro, ficha, usuario)))
                .orElseGet(() -> fichaAtual(canteiro));
    }

    @Transactional(readOnly = true)
    public List<HistoricoFichaCampoDTO> buscarHistorico(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return historicoRepository.findTop100ByCanteiroIdOrderByDataHoraDesc(id).stream()
                .map(HistoricoFichaCampoDTO::from)
                .toList();
    }

    @Transactional
    public FichaCampoDTO atualizarFicha(String id, AtualizarFichaCampoDTO dados, Usuario usuario) {
        Canteiro canteiro = buscarParaEscrita(id);
        authorizationService.exigirEdicao(canteiro, usuario);

        FichaCampo ficha = fichaRepository.findByCanteiroIdForUpdate(id).orElseGet(() -> new FichaCampo(canteiro));
        boolean aluno = usuario != null && usuario.getRole() == UsuarioRole.ALUNO;
        StatusFichaCampo statusAnterior = StatusFichaCampo.from(ficha.getStatusEntrega());
        StatusFichaCampo statusInformado = dados.statusEntrega();
        String dataPlantio = normalizarDataPlantio(dados.dataPlantio());
        if (aluno) {
            exigirCamposAprovacaoIntocados(dados, statusAnterior, statusInformado);
        } else {
            exigirUsoEndpointAprovacao(dados);
        }
        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setGrupo(dados.grupo());
        if (dados.turma() != null) {
            ficha.setTurma(dados.turma().isBlank() ? null : dados.turma().trim());
        }
        ficha.setCanteiroCodigo(valorOuPadrao(dados.canteiroCodigo(), canteiro.getCodigo()));
        ficha.setCultura(dados.cultura());
        ficha.setDataPlantio(dataPlantio);
        ficha.setEspacamento(dados.espacamento());
        ficha.setPlantasPorCanteiro(dados.plantasPorCanteiro());
        ficha.setAdubacao(dados.adubacao());
        ficha.setControlePragas(dados.controlePragas());
        ficha.setLimpaCapina(dados.limpaCapina());
        ficha.setObs(dados.obs());
        previsaoColheitaService.aplicar(ficha, dados, usuario);

        boolean conteudoAlterado = conteudoFoiAlterado(snapshot, historicoService.snapshot(ficha));
        if (aluno) {
            if (statusAnterior == StatusFichaCampo.APROVADO && conteudoAlterado) {
                if (statusInformado == StatusFichaCampo.PENDENTE) {
                    throw new org.springframework.web.server.ResponseStatusException(
                            org.springframework.http.HttpStatus.CONFLICT, "Transição de status inválida");
                }
                // A ficha foi modificada após o visto: invalida a avaliação anterior no servidor.
                ficha.setStatusEntrega(StatusFichaCampo.ENTREGUE.valor());
                ficha.setVistoAssinado(false);
                ficha.setDataVisto(null);
                ficha.setParecer(null);
            } else if (statusInformado != null) {
                validarTransicaoAluno(statusAnterior, statusInformado);
                ficha.setStatusEntrega(statusInformado.valor());
                if (statusAnterior == StatusFichaCampo.PENDENTE
                        && statusInformado == StatusFichaCampo.ENTREGUE) {
                    ficha.setDataEntrega(LocalDate.now().toString());
                }
            }
        } else if (statusAnterior == StatusFichaCampo.APROVADO && conteudoAlterado) {
            ficha.setStatusEntrega(StatusFichaCampo.ENTREGUE.valor());
            ficha.setVistoAssinado(false);
            ficha.setDataVisto(null);
            ficha.setParecer(null);
        }
        ficha.setUpdatedAt(Instant.now());
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return FichaCampoDTO.from(ficha, podeAprovar(canteiro, ficha, usuario));
    }

    @Transactional
    public FichaCampoDTO aprovarFicha(String id, AprovarFichaCampoDTO dados, Usuario usuario) {
        Canteiro canteiro = buscarParaEscrita(id);
        authorizationService.exigirEdicao(canteiro, usuario);
        if (usuario == null || (usuario.getRole() != UsuarioRole.PROFESSOR
                && usuario.getRole() != UsuarioRole.ADMIN)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Somente professor ou administrador pode aprovar a ficha");
        }

        FichaCampo ficha = fichaRepository.findByCanteiroIdForUpdate(id)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.CONFLICT, "A ficha ainda não foi entregue"));
        StatusFichaCampo status = StatusFichaCampo.from(ficha.getStatusEntrega());
        if (status != StatusFichaCampo.ENTREGUE) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Somente fichas entregues podem ser aprovadas");
        }
        Set<UUID> autoresProducao = autoresDaProducao(id);
        boolean participouDaProducao = participouDaProducao(ficha, usuario, autoresProducao);
        if (participouDaProducao) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "A aprovação deve ser realizada por uma pessoa diferente de quem editou a ficha");
        }

        Map<String, Object> snapshot = historicoService.snapshot(ficha);
        ficha.setStatusEntrega(StatusFichaCampo.APROVADO.valor());
        ficha.setVistoAssinado(true);
        ficha.setDataVisto(LocalDate.now().toString());
        ficha.setParecer(dados.parecer().trim());
        ficha.setUpdatedAt(Instant.now());
        ficha.setUpdatedBy(usuario);
        ficha = fichaRepository.save(ficha);
        historicoService.registrarDiferencas(snapshot, ficha, usuario);
        return FichaCampoDTO.from(ficha);
    }

    private boolean podeAprovar(Canteiro canteiro, FichaCampo ficha, Usuario usuario) {
        if (usuario == null || (usuario.getRole() != UsuarioRole.PROFESSOR
                && usuario.getRole() != UsuarioRole.ADMIN)
                || StatusFichaCampo.from(ficha.getStatusEntrega()) != StatusFichaCampo.ENTREGUE
                || !authorizationService.podeEditar(canteiro, usuario)) {
            return false;
        }
        return !participouDaProducao(ficha, usuario, autoresDaProducao(canteiro.getId()));
    }

    private boolean participouDaProducao(FichaCampo ficha, Usuario usuario, Set<UUID> autoresProducao) {
        UUID autorAtual = ficha.getUpdatedBy() == null ? null : ficha.getUpdatedBy().getId();
        return usuario.getId() != null
                && (autoresProducao.contains(usuario.getId())
                || (autoresProducao.isEmpty() && usuario.getId().equals(autorAtual)));
    }

    private Set<UUID> autoresDaProducao(String canteiroId) {
        return historicoRepository.findAllByCanteiroIdOrderByDataHoraDesc(canteiroId).stream()
                .filter(evento -> evento.getAlteracoes().stream()
                        .anyMatch(alteracao -> !CAMPOS_AVALIACAO_DOCENTE.contains(alteracao.getCampo())))
                .map(evento -> evento.getUsuario() == null ? null : evento.getUsuario().getId())
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    private void exigirCamposAprovacaoIntocados(
            AtualizarFichaCampoDTO dados,
            StatusFichaCampo statusAnterior,
            StatusFichaCampo statusInformado
    ) {
        if (dados.dataEntrega() != null || dados.vistoAssinado() != null
                || dados.dataVisto() != null || dados.parecer() != null) {
            throw new IllegalArgumentException("A data de entrega e os campos de avaliação são definidos pelo servidor");
        }
        if (statusInformado == StatusFichaCampo.APROVADO
                && statusAnterior != StatusFichaCampo.APROVADO) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Somente o endpoint de aprovação pode aprovar uma ficha");
        }
    }

    private void exigirUsoEndpointAprovacao(AtualizarFichaCampoDTO dados) {
        if (dados.statusEntrega() != null || dados.dataEntrega() != null
                || dados.vistoAssinado() != null || dados.dataVisto() != null || dados.parecer() != null) {
            throw new IllegalArgumentException("Use o endpoint de aprovação para alterar o status ou o parecer da ficha");
        }
    }

    private String normalizarDataPlantio(String valor) {
        if (valor == null || valor.isBlank()) return null;
        LocalDate data;
        try {
            data = LocalDate.parse(valor.trim());
        } catch (java.time.format.DateTimeParseException isoErro) {
            try {
                data = LocalDate.parse(valor.trim(), java.time.format.DateTimeFormatter.ofPattern("d/M/uuuu")
                        .withResolverStyle(java.time.format.ResolverStyle.STRICT));
            } catch (java.time.format.DateTimeParseException formatoErro) {
                throw new IllegalArgumentException("A data de plantio deve usar o formato AAAA-MM-DD ou D/M/AAAA");
            }
        }
        if (data.isBefore(LocalDate.of(1900, 1, 1)) || data.isAfter(LocalDate.now().plusDays(365))) {
            throw new IllegalArgumentException("A data de plantio está fora do intervalo plausível");
        }
        return data.toString();
    }
    private void validarTransicaoAluno(StatusFichaCampo anterior, StatusFichaCampo proximo) {
        if (anterior == proximo) return;
        if (anterior == StatusFichaCampo.PENDENTE && proximo == StatusFichaCampo.ENTREGUE) return;
        throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.CONFLICT, "Transição de status inválida");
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

    @Transactional(readOnly = true)
    public ResponsaveisRespostaDTO buscarResponsaveis(String id, Usuario usuario) {
        Canteiro canteiro = buscar(id);
        authorizationService.exigirLeitura(canteiro, usuario);
        return new ResponsaveisRespostaDTO(
                responsavelRepository.findByCanteiroIdOrderByOrdem(id).stream()
                        .map(vinculo -> AlunoResumoDTO.from(vinculo.getUsuario())).toList(),
                canteiro.getResponsaveisVersao()
        );
    }

    @Transactional
    public List<Usuario> substituirResponsaveis(String id, ResponsaveisDTO dados, Usuario professor) {
        Canteiro canteiro = buscarParaEscrita(id);
        authorizationService.exigirAdministracao(canteiro, professor);

        if (dados == null || dados.alunoIds() == null || dados.versao() == null) {
            throw new IllegalArgumentException("Informe a equipe e a versão atual dos responsáveis");
        }
        List<UUID> alunoIds = dados.alunoIds();
        if (alunoIds.size() > 3
                || alunoIds.stream().anyMatch(java.util.Objects::isNull)
                || alunoIds.stream().distinct().count() != alunoIds.size()) {
            throw new IllegalArgumentException("Um canteiro deve possuir de zero a tres alunos sem duplicidade");
        }

        if (dados.versao() != canteiro.getResponsaveisVersao()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "A equipe foi alterada por outra sessão; recarregue os dados antes de salvar");
        }
        List<CanteiroResponsavel> atuais = responsavelRepository.findByCanteiroIdOrderByOrdem(id);
        List<UUID> idsAtuais = atuais.stream().map(v -> v.getUsuario().getId()).toList();
        Set<UUID> novosIds = Set.copyOf(alunoIds);
        long removidos = idsAtuais.stream().filter(idAtual -> !novosIds.contains(idAtual)).count();
        if (removidos > 1 && !dados.confirmarRemocao()) {
            throw new IllegalArgumentException("Confirme a remoção de múltiplos responsáveis antes de salvar");
        }
        if (alunoIds.isEmpty() && !atuais.isEmpty() && !dados.confirmarRemocao()) {
            throw new IllegalArgumentException("Confirme a remoção de todos os responsáveis antes de salvar");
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
        if (!idsAtuais.equals(alunoIds)) {
            canteiro.incrementarVersaoResponsaveis();
            String anterioresTexto = idsAtuais.stream().map(UUID::toString).collect(Collectors.joining(","));
            String novosTexto = alunoIds.stream().map(UUID::toString).collect(Collectors.joining(","));
            historicoService.registrarAlteracaoManual(canteiro, professor, "responsaveis", anterioresTexto, novosTexto);
            auditoria.registrar(professor, "canteiro.responsaveis.alterados", "canteiro", id,
                    Map.of("alunoIds", idsAtuais), Map.of("alunoIds", List.copyOf(alunoIds)), "SUCESSO");
        }
        return alunos;
    }

    @Transactional
    public ResponsaveisRespostaDTO substituirResponsaveisComResposta(String id, ResponsaveisDTO dados, Usuario professor) {
        List<Usuario> atuais = substituirResponsaveis(id, dados, professor);
        Canteiro canteiro = buscar(id);
        return new ResponsaveisRespostaDTO(
                atuais.stream().map(AlunoResumoDTO::from).toList(),
                canteiro.getResponsaveisVersao()
        );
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

    private Canteiro buscarParaEscrita(String id) {
        return canteiroRepository.findByIdForUpdate(id).orElseThrow(() -> new CanteiroNotFoundException(id));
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
                        null,
                        false
                ));
    }

    private String valorOuPadrao(String valor, String padrao) {
        return valor == null || valor.isBlank() ? padrao : valor;
    }
}
