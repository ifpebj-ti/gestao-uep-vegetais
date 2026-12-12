package com.gestao.uep.domain.turma;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TurmaRepository extends JpaRepository<Turma, UUID> {
    Optional<Turma> findByCodigo(String codigo);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Turma t where t.codigo = :codigo")
    Optional<Turma> findByCodigoForUpdate(@Param("codigo") String codigo);
    boolean existsByCodigo(String codigo);
    List<Turma> findAllByProfessorIdAndUepOrderByCriadaEmDesc(UUID professorId, String uep);
    List<Turma> findAllByAlunos_IdOrderByCriadaEmDesc(UUID alunoId);
    List<Turma> findAllByOrderByCriadaEmDesc();
    boolean existsByAlunos_IdAndUep(UUID alunoId, String uep);
    @Query("select distinct t.uep from Turma t join t.alunos a where a.id = :alunoId")
    List<String> findUepsByAlunoId(@Param("alunoId") UUID alunoId);
}
