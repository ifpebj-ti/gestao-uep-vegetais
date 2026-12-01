package com.gestao.uep.domain.fruticultura;

import com.gestao.uep.domain.usuario.Usuario;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "quadra_pomar_responsaveis", uniqueConstraints = @UniqueConstraint(
        name = "uk_quadra_pomar_responsavel", columnNames = {"quadra_id", "usuario_id"}
))
@Getter
@NoArgsConstructor
public class QuadraPomarResponsavel {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quadra_id", nullable = false)
    private QuadraPomar quadra;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    public QuadraPomarResponsavel(QuadraPomar quadra, Usuario usuario) {
        this.quadra = quadra;
        this.usuario = usuario;
    }

    @PrePersist
    private void aoCriar() {
        criadoEm = Instant.now();
    }
}
