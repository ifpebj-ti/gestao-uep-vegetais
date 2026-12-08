package com.gestao.uep.domain.canteiro;

import com.gestao.uep.domain.usuario.Usuario;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;

@Entity
@Table(name = "terrenos_uep")
@Getter
@NoArgsConstructor
public class TerrenoUep {

    @Id
    @Column(length = 12)
    private String uep;

    @Column(name = "nome_area", nullable = false, length = 160)
    private String nomeArea;

    @Column(name = "largura_m", nullable = false, precision = 8, scale = 2)
    private BigDecimal larguraM;

    @Column(name = "comprimento_m", nullable = false, precision = 8, scale = 2)
    private BigDecimal comprimentoM;

    @Column(name = "origem_x", nullable = false, precision = 10, scale = 2)
    private BigDecimal origemX = new BigDecimal("-14.50");

    @Column(name = "origem_z", nullable = false, precision = 10, scale = 2)
    private BigDecimal origemZ = new BigDecimal("-19.00");

    @Column(name = "espacamento_grade_m", nullable = false, precision = 6, scale = 2)
    private BigDecimal espacamentoGradeM = new BigDecimal("0.50");

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_formato", nullable = false, length = 20)
    private TipoFormatoTerreno tipoFormato = TipoFormatoTerreno.RETANGULAR;

    @Version
    @Column(nullable = false)
    private long versao;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "atualizado_por")
    private Usuario atualizadoPor;

    public TerrenoUep(
            String uep,
            String nomeArea,
            BigDecimal larguraM,
            BigDecimal comprimentoM,
            BigDecimal origemX,
            BigDecimal origemZ,
            BigDecimal espacamentoGradeM,
            TipoFormatoTerreno tipoFormato
    ) {
        this.uep = uep;
        this.nomeArea = nomeArea;
        this.larguraM = larguraM;
        this.comprimentoM = comprimentoM;
        this.origemX = origemX;
        this.origemZ = origemZ;
        this.espacamentoGradeM = espacamentoGradeM;
        this.tipoFormato = tipoFormato;
    }

    public void atualizar(
            String nomeArea,
            BigDecimal larguraM,
            BigDecimal comprimentoM,
            BigDecimal espacamentoGradeM,
            TipoFormatoTerreno tipoFormato,
            Usuario atualizadoPor
    ) {
        this.nomeArea = nomeArea;
        this.larguraM = larguraM;
        this.comprimentoM = comprimentoM;
        if (espacamentoGradeM != null) {
            this.espacamentoGradeM = espacamentoGradeM;
        }
        if (tipoFormato != null) {
            this.tipoFormato = tipoFormato;
        }
        this.atualizadoPor = atualizadoPor;
    }

    public BigDecimal calcularAreaTotalM2() {
        return larguraM.multiply(comprimentoM).setScale(2, RoundingMode.HALF_UP);
    }

    @PrePersist
    private void aoCriar() {
        Instant agora = Instant.now();
        if (criadoEm == null) {
            criadoEm = agora;
        }
        atualizadoEm = agora;
    }

    @PreUpdate
    private void aoAtualizar() {
        atualizadoEm = Instant.now();
    }
}
