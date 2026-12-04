package com.gestao.uep.domain.fruticultura;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "plantas_pomar")
@Getter
@NoArgsConstructor
public class PlantaPomar {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quadra_id", nullable = false)
    private QuadraPomar quadra;

    @Column(nullable = false, length = 32)
    private String codigo;

    @Column(nullable = false, length = 120)
    private String cultura;

    @Column(nullable = false)
    private Integer coluna;

    @Column(nullable = false)
    private Integer linha;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EstadoPlantaPomar estado = EstadoPlantaPomar.ATIVA;

    @Version
    @Column(nullable = false)
    private long versao;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    public PlantaPomar(QuadraPomar quadra, String codigo, String cultura, Integer coluna, Integer linha,
                       EstadoPlantaPomar estado) {
        this.quadra = quadra;
        this.codigo = codigo;
        this.cultura = cultura;
        this.coluna = coluna;
        this.linha = linha;
        this.estado = estado == null ? EstadoPlantaPomar.ATIVA : estado;
    }

    public void atualizar(String codigo, String cultura, Integer coluna, Integer linha, EstadoPlantaPomar estado) {
        this.codigo = codigo;
        this.cultura = cultura;
        this.coluna = coluna;
        this.linha = linha;
        this.estado = estado;
    }

    public void remover() {
        this.estado = EstadoPlantaPomar.REMOVIDA;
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
