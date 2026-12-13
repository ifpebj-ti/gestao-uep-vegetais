import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const script = path.resolve('.github/scripts/validate-release-tag.mjs');
const version = fs.readFileSync('VERSION', 'utf8').trim();
const validTag = `gestao-uep-vegetais-v${version}`;

function run(tag) {
  return () => execFileSync(process.execPath, [script], {
    env: { ...process.env, GITHUB_REF_NAME: tag },
    stdio: 'pipe',
  });
}

test('aceita a tag canônica derivada de VERSION', () => {
  assert.match(run(validTag)().toString(), new RegExp(`Tag de release válida: ${validTag}`));
});

test('rejeita tag v sem o componente histórico', () => {
  assert.throws(run(`v${version}`), /diverge do contrato/);
});

test('rejeita versão de tag diferente de VERSION', () => {
  assert.throws(run('gestao-uep-vegetais-v99.99.99'), /diverge do contrato/);
});
