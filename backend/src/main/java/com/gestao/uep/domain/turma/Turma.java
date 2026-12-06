package com.gestao.uep.domain.turma;

import com.gestao.uep.domain.usuario.Usuario;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "turmas")
@Getter
@Setter
@NoArgsConstructor
public class Turma {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 8, unique = true)
    private String codigo;

    @Column(nullable = false, length = 120)
    private String nome;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "professor_id", nullable = false)
    private Usuario professor;

    @Column(nullable = false, length = 12)
    private String uep;

    @Column(name = "ano_semestre", nullable = false, length = 20)
    private String anoSemestre;

    @Column(name = "criada_em", nullable = false)
    private Instant criadaEm = Instant.now();

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "turma_alunos",
            joinColumns = @JoinColumn(name = "turma_id", nullable = false),
            inverseJoinColumns = @JoinColumn(name = "aluno_id", nullable = false))
    private Set<Usuario> alunos = new HashSet<>();
}
