# Plano: restringir criação de PROFESSOR ao convite administrativo

Design: [restrição de cadastro de professor](../superpowers/specs/2026-12-08-restricao-cadastro-professor-design.md).

## Tarefas

1. **Política institucional de email** — remover a exceção de email e manter identificação estrita dos domínios institucionais. Atualizar testes unitários para domínio docente, discente e endereço anteriormente excepcional.
2. **Google SSO e cadastro público** — impedir criação de PROFESSOR pelo domínio; permitir provisionamento de ALUNO somente por identidade Google institucional verificada; exigir conta persistida e ativa para PROFESSOR. Uniformizar resposta para contas não elegíveis e tornar `/registrar` uma resposta genérica sem side effects.
3. **Convite e compatibilidade** — provar que criar/aceitar convite segue ativando PROFESSOR, que o login Google liga o `subject` à conta existente sem mudar papel, e que a exceção legada preserva o papel armazenado. Documentar os contratos e não alterar os dados/migrações existentes.
4. **Validação final** — rodar testes backend e frontend pertinentes, build TypeScript/Vite e revisão ampla da branch; registrar limites herdados.

## Regras

- Nenhuma operação altera ou remove usuários existentes.
- Nenhum campo de papel/UEP fornecido pelo cliente ganha autoridade.
- Sem domínio exato e `hd` correspondente, Google SSO é rejeitado.
- O email de professor novo continua validado pela política administrativa vigente e permanece inativo até aceite do convite.
- Não expor se um email possui conta, convite pendente ou status interno nas respostas públicas.

## Validação e entrega

- Testes de controller e serviço para `POST /api/auth/registrar`, `POST /api/auth/login/google` e aceite de convite.
- Teste de domínio Google, `subject` persistido e preservação de papel de contas antigas.
- Executar `mvn --batch-mode test` em `backend/` e `npm run build` em `frontend/` se necessário para contrato.
- PR draft individual para a issue #244 baseada em `codex/issue-243-audit`, com `Closes #244`.
