import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ALLOWED_PUBLIC_BUNDLE_ITEMS,
  inspectFrontendBundle,
  scanBundleContent,
} from './check-frontend-bundle-security.mjs';

function createTempDist(files) {
  const distRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-security-'));
  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = path.join(distRoot, relativePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, 'utf8');
  }
  return distRoot;
}

test('aprova bundle limpo contendo VITE_GOOGLE_CLIENT_ID publico, /api e rotulos institucionais genericos', () => {
  const distDir = createTempDist({
    'index.html': '<!doctype html><html><title>Terrarium - IFPE Campus Belo Jardim</title></html>',
    'assets/index-clean.js':
      'const cfg={api:"/api",googleClientId:"1234567890-abc.apps.googleusercontent.com",institution:"IFPE Campus Belo Jardim"};',
  });

  const result = inspectFrontendBundle(distDir);
  assert.equal(result.valid, true);
  assert.equal(result.violations.length, 0);
  assert.equal(result.jsFiles, 1);
  assert.ok(ALLOWED_PUBLIC_BUNDLE_ITEMS.length >= 3);
});

test('bloqueia e-mails institucionais reais ou de demonstracao no bundle', () => {
  const violations = scanBundleContent(
    'assets/index.js',
    'const demo={p:"george@belojardim.ifpe.edu.br",a:"aluno@discente.ifpe.edu.br"};'
  );

  assert.equal(violations.length, 1);
  assert.equal(violations[0].ruleId, 'institutional-email');
  assert.deepEqual(violations[0].samples, [
    'george@belojardim.ifpe.edu.br',
    'aluno@discente.ifpe.edu.br',
  ]);
});

test('bloqueia codigos de demonstracao, seeds operacionais e IDs previsiveis', () => {
  const distDir = createTempDist({
    'assets/app.js':
      'const SEED_TURMAS=[{id:"turma-agro-2026-1",codigo:"AGRO-459"}];const hist="hist-seed-1";const col="col-01";',
  });

  const result = inspectFrontendBundle(distDir);
  assert.equal(result.valid, false);
  const ruleIds = new Set(result.violations.map((v) => v.ruleId));
  assert.ok(ruleIds.has('demo-codes-and-local-auth'));
  assert.ok(ruleIds.has('operational-seeds-and-predictable-ids'));
});

test('bloqueia nomes pessoais operacionais identificados na auditoria', () => {
  const violations = scanBundleContent(
    'assets/chunk.js',
    'const header="OLERICULTURA - George Guimarães";const student="Daniela Gusmão";'
  );

  assert.equal(violations.length, 1);
  assert.equal(violations[0].ruleId, 'personal-operational-names');
});

test('bloqueia regras proibidas de promocao de papel por dominio no cliente', () => {
  const violations = scanBundleContent(
    'assets/auth.js',
    'const ACADEMIC_DOMAINS={PROFESSOR:"x"};function identifyRoleByEmail(e){return e;}'
  );

  assert.equal(violations.length, 1);
  assert.equal(violations[0].ruleId, 'domain-role-promotion');
});

test('bloqueia segredos, chaves privadas, hashes BCrypt e client_secret do Google', () => {
  const violations = scanBundleContent(
    'assets/leak.js',
    'const client_secret="GOCSPX-abcdef1234567890";const hash="$2a$10$7eGHLf20eyWRGUocoV4FmO295xGLQVfpUVVR5gbOaRCimBhSFhBu2";'
  );

  assert.equal(violations.length, 1);
  assert.equal(violations[0].ruleId, 'secrets-and-credentials');
});

test('falha explicitamente quando o diretorio dist nao existe ou nao contem JS', () => {
  assert.throws(
    () => inspectFrontendBundle(path.join(os.tmpdir(), 'dist-inexistente-247')),
    /Diretorio de build ausente/
  );

  const emptyDist = createTempDist({ 'index.html': '<!doctype html>' });
  assert.throws(
    () => inspectFrontendBundle(emptyDist),
    /Nenhum arquivo JavaScript compilado encontrado/
  );
});

test('evita falsos positivos com rótulos institucionais genéricos, domínios fictícios de teste e arquivos não inspecionáveis', () => {
  const distDir = createTempDist({
    'index.html': '<!doctype html><html><body>IFPE Campus Belo Jardim - Terrarium</body></html>',
    'assets/styles.css': '.hero{content:"IFPE Belo Jardim"}',
    'assets/chunk.mjs': 'export const endpoints={api:"/api/turmas",label:"docente@instituicao.edu.br",test:"estudante@example.test"};',
    'assets/ignore.svg': '<svg><!-- george@belojardim.ifpe.edu.br --></svg>',
  });

  const result = inspectFrontendBundle(distDir);
  assert.equal(result.valid, true);
  assert.equal(result.scannedFiles, 3);
  assert.equal(result.jsFiles, 1);
  assert.equal(result.violations.length, 0);
});

test('detecta vazamentos em chunks lazy (.mjs/.js), HTML, CSS e limita amostras por regra sem falhar', () => {
  const distDir = createTempDist({
    'index.html': '<!-- ADMIN_BOOTSTRAP_PASSWORD -->',
    'nested/lazy-admin.mjs':
      'const u={k:"JWT_SECRET",g:"-----BEGIN RSA PRIVATE KEY-----",a:"AKIAIOSFODNN7EXAMPLE1",b:"local-admin-1",v:"VITE_ENABLE_LOCAL_AUTH",c:"turma-frut-2026-1",d:"SEED_VINCULOS",e:"col-10",n1:"Ana Beatriz Souza",n2:"Carla Mendes",n3:"Roberto Almeida"};',
    'nested/extra.css': '/* a1@ifpe.edu.br a2@ifpe.edu.br a3@ifpe.edu.br a4@ifpe.edu.br a5@ifpe.edu.br a6@ifpe.edu.br */',
  });

  const result = inspectFrontendBundle(distDir);
  assert.equal(result.valid, false);
  const rulesTriggered = new Set(result.violations.map((v) => v.ruleId));
  assert.ok(rulesTriggered.has('secrets-and-credentials'));
  assert.ok(rulesTriggered.has('demo-codes-and-local-auth'));
  assert.ok(rulesTriggered.has('operational-seeds-and-predictable-ids'));
  assert.ok(rulesTriggered.has('personal-operational-names'));
  assert.ok(rulesTriggered.has('institutional-email'));

  const emailViolation = result.violations.find((v) => v.ruleId === 'institutional-email');
  assert.equal(emailViolation?.samples.length, 5);
});

test('CLI do gate retorna exit code 0 para bundle limpo e exit code 1 para bundle violado', () => {
  const scriptPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    'check-frontend-bundle-security.mjs'
  );

  const cleanDist = createTempDist({
    'index.html': '<!doctype html>',
    'assets/index.js': 'console.log("Terrarium OK");',
  });
  const okRun = spawnSync(process.execPath, [scriptPath, cleanDist], { encoding: 'utf8' });
  assert.equal(okRun.status, 0);
  assert.match(okRun.stdout, /Frontend bundle security gate passed/);

  const badDist = createTempDist({
    'index.html': '<!doctype html>',
    'assets/lazy.js': 'const cod="FRUT-102";',
  });
  const failRun = spawnSync(process.execPath, [scriptPath, badDist], { encoding: 'utf8' });
  assert.equal(failRun.status, 1);
  assert.match(failRun.stderr, /Frontend bundle security gate failed/);
});
