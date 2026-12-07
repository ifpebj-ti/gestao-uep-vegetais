package com.gestao.uep.domain.usuario;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface MfaRecoveryCodeRepository extends JpaRepository<MfaRecoveryCode, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from MfaRecoveryCode c where c.usuario.id = :usuarioId and c.usadoEm is null")
    List<MfaRecoveryCode> findUnusedByUsuarioIdForUpdate(@Param("usuarioId") UUID usuarioId);

    void deleteAllByUsuarioId(UUID usuarioId);
}
