package com.gestao.uep.domain.canteiro;

import com.gestao.uep.domain.usuario.Uep;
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
@Table(name = "canteiros")
@Getter
@NoArgsConstructor
public class Canteiro {

    private static final BigDecimal LARGURA_PADRAO_M = new BigDecimal("5.20");
    private static final BigDecimal COMPRIMENTO_PADRAO_M = new BigDecimal("1.60");
    private static final BigDecimal ZERO_2 = new BigDecimal("0.00");
    private static final BigDecimal ZERO_4 = new BigDecimal("0.0000");

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 32)
    private String codigo;

    @Column(nullable = false)
    private String nome;

    @Column(nullable = false, length = 12)
    private String uep;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoCanteiro tipo = TipoCanteiro.HORTALICA;

    @Column(length = 120)
    private String setor;

    @Column(name = "pos_x", nullable = false, precision = 10, scale = 2)
    private BigDecimal posX = ZERO_2;

    @Column(name = "pos_z", nullable = false, precision = 10, scale = 2)
    private BigDecimal posZ = ZERO_2;

    @Column(name = "largura_m", nullable = false, precision = 8, scale = 2)
    private BigDecimal larguraM = LARGURA_PADRAO_M;

    @Column(name = "comprimento_m", nullable = false, precision = 8, scale = 2)
    private BigDecimal comprimentoM = COMPRIMENTO_PADRAO_M;

    @Column(name = "rotacao_rad", nullable = false, precision = 8, scale = 4)
    private BigDecimal rotacaoRad = ZERO_4;

    @Column(nullable = false)
    private boolean ativo = true;

    @Version
    @Column(nullable = false)
    private long versao;

    @Column(name = "responsaveis_versao", nullable = false)
    private long responsaveisVersao;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "atualizado_por")
    private Usuario atualizadoPor;

    @Column(name = "desativado_em")
    private Instant desativadoEm;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "desativado_por")
    private Usuario desativadoPor;

    public Canteiro(String id, String codigo, String nome) {
        this(id, codigo, nome, Uep.OLERICULTURA);
    }

    public Canteiro(String id, String codigo, String nome, String uep) {
        this(
                id,
                codigo,
                nome,
                uep,
                TipoCanteiro.HORTALICA,
                null,
                ZERO_2,
                ZERO_2,
                LARGURA_PADRAO_M,
                COMPRIMENTO_PADRAO_M,
                ZERO_4,
                null
        );
    }

    public Canteiro(
            String id,
            String codigo,
            String nome,
            String uep,
            TipoCanteiro tipo,
            String setor,
            BigDecimal posX,
            BigDecimal posZ,
            BigDecimal larguraM,
            BigDecimal comprimentoM,
            BigDecimal rotacaoRad,
            Usuario atualizadoPor
    ) {
        this.id = id;
        this.codigo = codigo;
        this.nome = nome;
        this.uep = uep;
        this.tipo = tipo == null ? TipoCanteiro.HORTALICA : tipo;
        this.setor = setor;
        this.posX = posX == null ? ZERO_2 : posX;
        this.posZ = posZ == null ? ZERO_2 : posZ;
        this.larguraM = larguraM == null ? LARGURA_PADRAO_M : larguraM;
        this.comprimentoM = comprimentoM == null ? COMPRIMENTO_PADRAO_M : comprimentoM;
        this.rotacaoRad = rotacaoRad == null ? ZERO_4 : rotacaoRad;
        this.ativo = true;
        this.atualizadoPor = atualizadoPor;
    }

    public void atualizarLayout(
            String codigo,
            String nome,
            TipoCanteiro tipo,
            String setor,
            BigDecimal posX,
            BigDecimal posZ,
            BigDecimal larguraM,
            BigDecimal comprimentoM,
            BigDecimal rotacaoRad,
            Usuario atualizadoPor
    ) {
        this.codigo = codigo;
        this.nome = nome;
        if (tipo != null) {
            this.tipo = tipo;
        }
        this.setor = setor;
        this.posX = posX;
        this.posZ = posZ;
        this.larguraM = larguraM;
        this.comprimentoM = comprimentoM;
        this.rotacaoRad = rotacaoRad == null ? ZERO_4 : rotacaoRad;
        this.atualizadoPor = atualizadoPor;
    }

    public void desativar(Usuario operador) {
        Instant agora = Instant.now();
        this.ativo = false;
        this.desativadoEm = agora;
        this.desativadoPor = operador;
        this.atualizadoPor = operador;
        this.atualizadoEm = agora;
    }

    public BigDecimal calcularAreaM2() {
        BigDecimal largura = larguraM == null ? LARGURA_PADRAO_M : larguraM;
        BigDecimal comprimento = comprimentoM == null ? COMPRIMENTO_PADRAO_M : comprimentoM;
        return largura.multiply(comprimento).setScale(2, RoundingMode.HALF_UP);
    }

    public void incrementarVersaoResponsaveis() {
        responsaveisVersao++;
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
