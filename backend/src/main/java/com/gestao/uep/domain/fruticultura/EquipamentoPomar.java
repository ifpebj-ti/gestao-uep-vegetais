package com.gestao.uep.domain.fruticultura;

import com.gestao.uep.domain.usuario.Uep;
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
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "equipamentos_pomar")
@Getter
@NoArgsConstructor
public class EquipamentoPomar {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 160)
    private String nome;

    @Column(nullable = false, length = 12)
    private String uep = Uep.FRUTICULTURA;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CategoriaEquipamentoPomar categoria;

    @Column(name = "quantidade_total", nullable = false)
    private Integer quantidadeTotal;

    @Column(name = "quantidade_disponivel", nullable = false)
    private Integer quantidadeDisponivel;

    @Column(nullable = false, length = 40)
    private String unidade;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EstadoEquipamentoPomar estado;

    @Column(nullable = false, length = 180)
    private String localizacao;

    @Column(name = "ultima_manutencao")
    private LocalDate ultimaManutencao;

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

    public EquipamentoPomar(String nome, CategoriaEquipamentoPomar categoria, Integer quantidadeTotal,
                            Integer quantidadeDisponivel, String unidade, EstadoEquipamentoPomar estado,
                            String localizacao, LocalDate ultimaManutencao) {
        this(nome, categoria, quantidadeTotal, quantidadeDisponivel, unidade, estado, localizacao,
                ultimaManutencao, null);
    }

    public EquipamentoPomar(String nome, CategoriaEquipamentoPomar categoria, Integer quantidadeTotal,
                            Integer quantidadeDisponivel, String unidade, EstadoEquipamentoPomar estado,
                            String localizacao, LocalDate ultimaManutencao, Usuario atualizadoPor) {
        this.nome = nome;
        this.uep = Uep.FRUTICULTURA;
        this.categoria = categoria;
        this.quantidadeTotal = quantidadeTotal;
        this.quantidadeDisponivel = quantidadeDisponivel;
        this.unidade = unidade;
        this.estado = estado;
        this.localizacao = localizacao;
        this.ultimaManutencao = ultimaManutencao;
        this.atualizadoPor = atualizadoPor;
    }

    public void atualizar(String nome, CategoriaEquipamentoPomar categoria, Integer quantidadeTotal,
                          Integer quantidadeDisponivel, String unidade, EstadoEquipamentoPomar estado,
                          String localizacao, LocalDate ultimaManutencao, Usuario atualizadoPor) {
        this.nome = nome;
        this.categoria = categoria;
        this.quantidadeTotal = quantidadeTotal;
        this.quantidadeDisponivel = quantidadeDisponivel;
        this.unidade = unidade;
        this.estado = estado;
        this.localizacao = localizacao;
        this.ultimaManutencao = ultimaManutencao;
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
