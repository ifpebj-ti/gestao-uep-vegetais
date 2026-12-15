package com.gestao.uep.domain.tarefa;

import com.gestao.uep.domain.canteiro.Canteiro;
import com.gestao.uep.domain.turma.Turma;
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
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "tarefas_aluno")
@Getter
@NoArgsConstructor
public class TarefaAluno {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "canteiro_id", nullable = false)
    private Canteiro canteiro;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "turma_id")
    private Turma turma;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "aluno_id", nullable = false)
    private Usuario aluno;

    @Column(nullable = false, length = 160)
    private String titulo;

    @Column(columnDefinition = "TEXT")
    private String descricao;

    @Column(nullable = false, length = 24)
    private String tipo;

    @Column(name = "data_limite", length = 20)
    private String dataLimite;

    @Column(nullable = false)
    private boolean concluida = false;

    @Column(name = "concluida_em")
    private Instant concluidaEm;

    @Column(name = "visto_professor", nullable = false)
    private boolean vistoProfessor = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "visto_por_id")
    private Usuario vistoPor;

    @Column(name = "visto_por_nome", length = 255)
    private String vistoPorNome;

    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;

    public TarefaAluno(
            Canteiro canteiro,
            Turma turma,
            Usuario aluno,
            String titulo,
            String descricao,
            String tipo,
            String dataLimite
    ) {
        this.canteiro = canteiro;
        this.turma = turma;
        this.aluno = aluno;
        this.titulo = titulo;
        this.descricao = descricao;
        this.tipo = tipo;
        this.dataLimite = dataLimite;
    }

    public void alterarConclusao(boolean concluida) {
        this.concluida = concluida;
        this.concluidaEm = concluida ? Instant.now() : null;
    }

    public void concederVisto(Usuario professor) {
        this.vistoProfessor = true;
        this.vistoPor = professor;
        this.vistoPorNome = professor.getNome();
    }

    @PrePersist
    private void aoCriar() {
        if (this.criadaEm == null) {
            this.criadaEm = Instant.now();
        }
    }
}
