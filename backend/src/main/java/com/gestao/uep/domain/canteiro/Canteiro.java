package com.gestao.uep.domain.canteiro;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "canteiros")
@Getter
@NoArgsConstructor
public class Canteiro {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, unique = true, length = 32)
    private String codigo;

    @Column(nullable = false)
    private String nome;

    @Column(nullable = false, length = 12)
    private String uep;

    @Column(name = "responsaveis_versao", nullable = false)
    private long responsaveisVersao;

    public void incrementarVersaoResponsaveis() {
        responsaveisVersao++;
    }

    public Canteiro(String id, String codigo, String nome) {
        this(id, codigo, nome, "olericultura");
    }

    public Canteiro(String id, String codigo, String nome, String uep) {
        this.id = id;
        this.codigo = codigo;
        this.nome = nome;
        this.uep = uep;
    }
}
