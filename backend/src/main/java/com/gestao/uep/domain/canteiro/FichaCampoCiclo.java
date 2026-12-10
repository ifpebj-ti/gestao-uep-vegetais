package com.gestao.uep.domain.canteiro;

import com.gestao.uep.domain.usuario.Usuario;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "fichas_campo_ciclos")
@Getter
@Setter
@NoArgsConstructor
public class FichaCampoCiclo {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "canteiro_id", nullable = false)
    private Canteiro canteiro;

    @Column(name = "ciclo_producao", nullable = false)
    private Integer cicloProducao;

    @Column(columnDefinition = "TEXT")
    private String grupo;

    @Column(length = 180)
    private String turma;

    @Column(name = "canteiro_codigo", length = 32)
    private String canteiroCodigo;

    @Column(columnDefinition = "TEXT")
    private String cultura;

    @Column(name = "data_plantio", length = 32)
    private String dataPlantio;

    @Column(columnDefinition = "TEXT")
    private String espacamento;

    @Column(name = "plantas_por_canteiro", columnDefinition = "TEXT")
    private String plantasPorCanteiro;

    @Column(name = "previsao_colheita", length = 32)
    private String previsaoColheita;

    @Column(columnDefinition = "TEXT")
    private String adubacao;

    @Column(name = "controle_pragas", columnDefinition = "TEXT")
    private String controlePragas;

    @Column(name = "limpa_capina", columnDefinition = "TEXT")
    private String limpaCapina;

    @Column(name = "observacoes", columnDefinition = "TEXT")
    private String obs;

    @Column(name = "area_canteiro_m2", precision = 10, scale = 2)
    private BigDecimal areaCanteiroM2;

    @Column(name = "plantas_por_canteiro_valor", precision = 12, scale = 2)
    private BigDecimal plantasPorCanteiroValor;

    @Column(name = "previsao_colheita_kg", precision = 12, scale = 2)
    private BigDecimal previsaoColheitaKg;

    @Column(name = "status_entrega", nullable = false, length = 32)
    private String statusEntrega;

    @Column(name = "data_entrega", length = 32)
    private String dataEntrega;

    @Column(name = "visto_assinado", nullable = false)
    private boolean vistoAssinado;

    @Column(name = "data_visto", length = 32)
    private String dataVisto;

    @Column(columnDefinition = "TEXT")
    private String parecer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "produzido_por")
    private Usuario produzidoPor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "entregue_por")
    private Usuario entreguePor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "aprovado_por")
    private Usuario aprovadoPor;

    @Column(name = "responsaveis_snapshot", columnDefinition = "TEXT")
    private String responsaveisSnapshot;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reaberto_por")
    private Usuario reabertoPor;

    @Column(name = "data_reabertura", length = 32)
    private String dataReabertura;

    @Column(name = "justificativa_reabertura", columnDefinition = "TEXT")
    private String justificativaReabertura;

    @Column(name = "arquivado_em", nullable = false)
    private Instant arquivadoEm;

    public static FichaCampoCiclo from(
            FichaCampo ficha,
            String responsaveisSnapshot,
            Usuario reabertoPor,
            String dataReabertura,
            String justificativaReabertura,
            Instant arquivadoEm
    ) {
        FichaCampoCiclo ciclo = new FichaCampoCiclo();
        ciclo.setCanteiro(ficha.getCanteiro());
        ciclo.setCicloProducao(ficha.getCicloProducao() == null || ficha.getCicloProducao() < 1
                ? 1 : ficha.getCicloProducao());
        ciclo.setGrupo(ficha.getGrupo());
        ciclo.setTurma(ficha.getTurma());
        ciclo.setCanteiroCodigo(ficha.getCanteiroCodigo());
        ciclo.setCultura(ficha.getCultura());
        ciclo.setDataPlantio(ficha.getDataPlantio());
        ciclo.setEspacamento(ficha.getEspacamento());
        ciclo.setPlantasPorCanteiro(ficha.getPlantasPorCanteiro());
        ciclo.setPrevisaoColheita(ficha.getPrevisaoColheita());
        ciclo.setAdubacao(ficha.getAdubacao());
        ciclo.setControlePragas(ficha.getControlePragas());
        ciclo.setLimpaCapina(ficha.getLimpaCapina());
        ciclo.setObs(ficha.getObs());
        ciclo.setAreaCanteiroM2(ficha.getAreaCanteiroM2());
        ciclo.setPlantasPorCanteiroValor(ficha.getPlantasPorCanteiroValor());
        ciclo.setPrevisaoColheitaKg(ficha.getPrevisaoColheitaKg());
        ciclo.setStatusEntrega(ficha.getStatusEntrega());
        ciclo.setDataEntrega(ficha.getDataEntrega());
        ciclo.setVistoAssinado(ficha.isVistoAssinado());
        ciclo.setDataVisto(ficha.getDataVisto());
        ciclo.setParecer(ficha.getParecer());
        ciclo.setProduzidoPor(ficha.getProduzidoPor());
        ciclo.setEntreguePor(ficha.getEntreguePor());
        ciclo.setAprovadoPor(ficha.getAprovadoPor());
        ciclo.setResponsaveisSnapshot(responsaveisSnapshot);
        ciclo.setReabertoPor(reabertoPor);
        ciclo.setDataReabertura(dataReabertura);
        ciclo.setJustificativaReabertura(justificativaReabertura);
        ciclo.setArquivadoEm(arquivadoEm);
        return ciclo;
    }
}
