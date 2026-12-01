package com.gestao.uep.domain.fruticultura;

import com.gestao.uep.domain.usuario.Usuario;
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
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "manejos_pomar")
@Getter
@NoArgsConstructor
public class ManejoPomar {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quadra_id", nullable = false)
    private QuadraPomar quadra;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "planta_id")
    private PlantaPomar planta;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TipoManejoPomar tipo;

    @Column(nullable = false, length = 2000)
    private String descricao;

    @Column(name = "realizado_em", nullable = false)
    private Instant realizadoEm;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SituacaoManejoPomar situacao;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "responsavel_id", nullable = false)
    private Usuario responsavel;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    public ManejoPomar(QuadraPomar quadra, PlantaPomar planta, TipoManejoPomar tipo, String descricao,
                       Instant realizadoEm, SituacaoManejoPomar situacao, Usuario responsavel) {
        this.quadra = quadra;
        this.planta = planta;
        this.tipo = tipo;
        this.descricao = descricao;
        this.realizadoEm = realizadoEm;
        this.situacao = situacao == null ? SituacaoManejoPomar.PLANEJADO : situacao;
        this.responsavel = responsavel;
    }

    @PrePersist
    private void aoCriar() {
        criadoEm = Instant.now();
    }
}
