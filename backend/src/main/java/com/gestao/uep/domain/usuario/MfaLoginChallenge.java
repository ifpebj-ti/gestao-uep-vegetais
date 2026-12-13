package com.gestao.uep.domain.usuario;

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

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "usuario_mfa_desafios_login")
@Getter
@NoArgsConstructor
public class MfaLoginChallenge {

    public static final int LIMITE_TENTATIVAS = 5;

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Column(name = "desafio_hash", nullable = false, unique = true, length = 64)
    private String desafioHash;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "expira_em", nullable = false)
    private Instant expiraEm;

    @Column(nullable = false)
    private short tentativas;

    @Column(name = "consumido_em")
    private Instant consumidoEm;

    public MfaLoginChallenge(Usuario usuario, String desafioHash, Instant expiraEm) {
        this.usuario = usuario;
        this.desafioHash = desafioHash;
        this.criadoEm = Instant.now();
        this.expiraEm = expiraEm;
    }

    public void registrarTentativaInvalida() {
        if (this.tentativas < LIMITE_TENTATIVAS) {
            this.tentativas++;
        }
        if (this.tentativas >= LIMITE_TENTATIVAS) {
            consumir();
        }
    }

    public void consumir() {
        this.consumidoEm = Instant.now();
    }
}
