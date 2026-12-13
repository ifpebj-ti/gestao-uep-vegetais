import { UserRole } from '../../../types/auth';

const VALID_AUTHORITATIVE_ROLES: readonly UserRole[] = [
  'ADMIN',
  'PROFESSOR',
  'ALUNO',
  'USUARIO',
] as const;

/**
 * Valida e normaliza exclusivamente o papel (role) autoritativo retornado pelo backend.
 *
 * REQUISITOS DE SEGURANÇA APPSEC (Issue #247):
 * 1. Nenhuma regra de derivação ou promoção de papel por e-mail/domínio existe no cliente.
 * 2. Apenas papéis explicitamente emitidos e confirmados pelo servidor (/api/auth/me) são aceitos.
 * 3. Comportamento fail-closed: papéis ausentes ou desconhecidos retornam null.
 */
export function resolveAuthoritativeRole(role?: string | null): UserRole | null {
  if (typeof role !== 'string') {
    return null;
  }

  const normalized = role.toUpperCase().trim();
  if ((VALID_AUTHORITATIVE_ROLES as readonly string[]).includes(normalized)) {
    return normalized as UserRole;
  }

  return null;
}
