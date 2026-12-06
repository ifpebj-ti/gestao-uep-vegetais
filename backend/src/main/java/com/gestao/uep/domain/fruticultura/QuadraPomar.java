package com.gestao.uep.domain.fruticultura;

import com.gestao.uep.domain.usuario.Uep;
import com.gestao.uep.domain.usuario.Usuario;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "quadras_pomar")
@Getter
@NoArgsConstructor
public class QuadraPomar {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 32)
    private String codigo;

    @Column(nullable = false, length = 120)
    private String nome;

    @Column(nullable = false, length = 12)
    private String uep = Uep.FRUTICULTURA;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoQuadraPomar tipo;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_fruteira", nullable = false, length = 20)
    private TipoFruteira tipoFruteira;

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "quadra_pomar_culturas", joinColumns = @JoinColumn(name = "quadra_id"))
    @OrderColumn(name = "ordem")
    @Column(name = "cultura", nullable = false, length = 80)
    private List<String> culturas = new ArrayList<>();

    @Column(name = "origem_x_px", nullable = false)
    private Integer origemXPx;

    @Column(name = "origem_y_px", nullable = false)
    private Integer origemYPx;

    @Column(nullable = false)
    private Integer colunas;

    @Column(nullable = false)
    private Integer linhas;

    @Column(name = "passo_x_px", nullable = false, precision = 10, scale = 3)
    private BigDecimal passoXPx;

    @Column(name = "passo_y_px", nullable = false, precision = 10, scale = 3)
    private BigDecimal passoYPx;

    @Column(name = "largura_px", nullable = false, precision = 10, scale = 3)
    private BigDecimal larguraPx;

    @Column(name = "altura_px", nullable = false, precision = 10, scale = 3)
    private BigDecimal alturaPx;

    @Column(name = "rotacao_graus", nullable = false, precision = 8, scale = 3)
    private BigDecimal rotacaoGraus;

    @Column(nullable = false)
    private boolean ativo = true;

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

    public QuadraPomar(
            String id,
            String codigo,
            String nome,
            TipoQuadraPomar tipo,
            TipoFruteira tipoFruteira,
            List<String> culturas,
            Integer origemXPx,
            Integer origemYPx,
            Integer colunas,
            Integer linhas,
            BigDecimal passoXPx,
            BigDecimal passoYPx,
            BigDecimal larguraPx,
            BigDecimal alturaPx,
            BigDecimal rotacaoGraus
    ) {
        this(id, codigo, nome, tipo, tipoFruteira, culturas, origemXPx, origemYPx, colunas, linhas,
                passoXPx, passoYPx, larguraPx, alturaPx, rotacaoGraus, null);
    }

    public QuadraPomar(
            String id,
            String codigo,
            String nome,
            TipoQuadraPomar tipo,
            TipoFruteira tipoFruteira,
            List<String> culturas,
            Integer origemXPx,
            Integer origemYPx,
            Integer colunas,
            Integer linhas,
            BigDecimal passoXPx,
            BigDecimal passoYPx,
            BigDecimal larguraPx,
            BigDecimal alturaPx,
            BigDecimal rotacaoGraus,
            Usuario atualizadoPor
    ) {
        this.id = id;
        this.codigo = codigo;
        this.nome = nome;
        this.uep = Uep.FRUTICULTURA;
        this.tipo = tipo;
        this.tipoFruteira = tipoFruteira;
        this.culturas = culturas == null ? new ArrayList<>() : new ArrayList<>(culturas);
        this.origemXPx = origemXPx;
        this.origemYPx = origemYPx;
        this.colunas = colunas;
        this.linhas = linhas;
        this.passoXPx = passoXPx;
        this.passoYPx = passoYPx;
        this.larguraPx = larguraPx;
        this.alturaPx = alturaPx;
        this.rotacaoGraus = rotacaoGraus;
        this.atualizadoPor = atualizadoPor;
    }

    public void atualizar(
            String codigo,
            String nome,
            TipoQuadraPomar tipo,
            TipoFruteira tipoFruteira,
            List<String> culturas,
            Integer origemXPx,
            Integer origemYPx,
            Integer colunas,
            Integer linhas,
            BigDecimal passoXPx,
            BigDecimal passoYPx,
            BigDecimal larguraPx,
            BigDecimal alturaPx,
            BigDecimal rotacaoGraus,
            Usuario atualizadoPor
    ) {
        this.codigo = codigo;
        this.nome = nome;
        this.tipo = tipo;
        this.tipoFruteira = tipoFruteira;
        this.culturas.clear();
        if (culturas != null) {
            this.culturas.addAll(culturas);
        }
        this.origemXPx = origemXPx;
        this.origemYPx = origemYPx;
        this.colunas = colunas;
        this.linhas = linhas;
        this.passoXPx = passoXPx;
        this.passoYPx = passoYPx;
        this.larguraPx = larguraPx;
        this.alturaPx = alturaPx;
        this.rotacaoGraus = rotacaoGraus;
        this.atualizadoPor = atualizadoPor;
    }

    public void remover(Usuario atualizadoPor) {
        this.ativo = false;
        this.atualizadoPor = atualizadoPor;
    }

    @PrePersist
    private void aoCriar() {
        Instant agora = Instant.now();
        criadoEm = agora;
        atualizadoEm = agora;
    }

    @PreUpdate
    private void aoAtualizar() {
        atualizadoEm = Instant.now();
    }
}
