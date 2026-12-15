package com.gestao.uep.domain.tarefa;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface TarefaAlunoRepository extends JpaRepository<TarefaAluno, UUID> {

    @Query("SELECT t FROM TarefaAluno t JOIN FETCH t.aluno JOIN FETCH t.canteiro LEFT JOIN FETCH t.turma " +
            "WHERE t.aluno.id = :alunoId ORDER BY t.criadaEm DESC")
    List<TarefaAluno> findAllByAlunoId(@Param("alunoId") UUID alunoId);

    @Query("SELECT t FROM TarefaAluno t JOIN FETCH t.aluno JOIN FETCH t.canteiro LEFT JOIN FETCH t.turma " +
            "WHERE t.aluno.id = :alunoId AND t.canteiro.id = :canteiroId ORDER BY t.criadaEm DESC")
    List<TarefaAluno> findAllByAlunoIdAndCanteiroId(@Param("alunoId") UUID alunoId, @Param("canteiroId") String canteiroId);

    @Query("SELECT t FROM TarefaAluno t JOIN FETCH t.aluno JOIN FETCH t.canteiro LEFT JOIN FETCH t.turma " +
            "WHERE t.canteiro.id = :canteiroId ORDER BY t.criadaEm DESC")
    List<TarefaAluno> findAllByCanteiroId(@Param("canteiroId") String canteiroId);

    @Query("SELECT t FROM TarefaAluno t JOIN FETCH t.aluno JOIN FETCH t.canteiro LEFT JOIN FETCH t.turma " +
            "WHERE t.canteiro.uep = :uep ORDER BY t.criadaEm DESC")
    List<TarefaAluno> findAllByCanteiroUep(@Param("uep") String uep);
}
