import { describe, it, expect } from 'vitest';
import * as roleModule from './roleIdentifier';
import { resolveAuthoritativeRole } from './roleIdentifier';

describe('roleIdentifier - Papel Autoritativo do Backend (Fail-Closed)', () => {
  it('deve aceitar exclusivamente papéis autoritativos válidos retornados pelo backend', () => {
    expect(resolveAuthoritativeRole('ALUNO')).toBe('ALUNO');
    expect(resolveAuthoritativeRole('PROFESSOR')).toBe('PROFESSOR');
    expect(resolveAuthoritativeRole('ADMIN')).toBe('ADMIN');
    expect(resolveAuthoritativeRole('USUARIO')).toBe('USUARIO');
  });

  it('deve normalizar espaços e capitalização de papéis válidos', () => {
    expect(resolveAuthoritativeRole(' professor ')).toBe('PROFESSOR');
    expect(resolveAuthoritativeRole('admin')).toBe('ADMIN');
    expect(resolveAuthoritativeRole('Aluno')).toBe('ALUNO');
  });

  it('SEGURANÇA (Fail-Closed): deve retornar null para papéis ausentes, vazios ou desconhecidos', () => {
    expect(resolveAuthoritativeRole(undefined)).toBeNull();
    expect(resolveAuthoritativeRole(null)).toBeNull();
    expect(resolveAuthoritativeRole('')).toBeNull();
    expect(resolveAuthoritativeRole('   ')).toBeNull();
    expect(resolveAuthoritativeRole('SUPERADMIN')).toBeNull();
    expect(resolveAuthoritativeRole('COORDINATOR')).toBeNull();
  });

  it('SEGURANÇA: não deve derivar papel a partir de e-mails ou domínios institucionais', () => {
    expect(resolveAuthoritativeRole('admin@belojardim.ifpe.edu.br')).toBeNull();
    expect(resolveAuthoritativeRole('docente@belojardim.ifpe.edu.br')).toBeNull();
    expect(resolveAuthoritativeRole('docente@ifpe.edu.br')).toBeNull();
    expect(resolveAuthoritativeRole('estudante@discente.ifpe.edu.br')).toBeNull();
  });

  it('SEGURANÇA: módulo não deve expor regras legadas de derivação por domínio', () => {
    expect('ACADEMIC_DOMAINS' in roleModule).toBe(false);
    expect('identifyRoleByEmail' in roleModule).toBe(false);
  });
});
