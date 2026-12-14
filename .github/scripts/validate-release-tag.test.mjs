import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

import { readReleaseVersion, validateReleaseTag } from './validate-release-tag.mjs';

const script = path.resolve('.github/scripts/validate-release-tag.mjs');
const version = fs.readFileSync('VERSION', 'utf8').trim();
const validTag = `gestao-uep-vegetais-v${version}`;

function run(tag) {
  const env = { ...process.env };
  if (tag === undefined) {
    delete env.GITHUB_REF_NAME;
  } else {
    env.GITHUB_REF_NAME = tag;
  }
  return () => execFileSync(process.execPath, [script], {
    env,
    stdio: 'pipe',
  });
}

function createVersionFixture(content) {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'release-tag-'));
  if (content !== undefined) {
    fs.writeFileSync(path.join(fixtureRoot, 'VERSION'), content);
  }
  return fixtureRoot;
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

test('rejeita GITHUB_REF_NAME ausente', () => {
  assert.throws(run(undefined), /GITHUB_REF_NAME não foi informado/);
});

test('rejeita GITHUB_REF_NAME vazio', () => {
  assert.throws(run(''), /GITHUB_REF_NAME não foi informado/);
});

test('rejeita espaços antes ou depois da tag', () => {
  assert.throws(run(` ${validTag}`), /diverge do contrato/);
  assert.throws(run(`${validTag} `), /diverge do contrato/);
  assert.throws(run(`  ${validTag}  `), /diverge do contrato/);
});

test('rejeita quebra de linha no nome da referência', () => {
  assert.throws(run(`${validTag}\n`), /diverge do contrato/);
  assert.throws(run(`${validTag}\r\n`), /diverge do contrato/);
});

test('rejeita tag de pré-release', () => {
  assert.throws(run(`${validTag}-rc.1`), /diverge do contrato/);
});

test('rejeita versão com zeros à esquerda na tag ou em VERSION', () => {
  assert.throws(run('gestao-uep-vegetais-v0.01.9'), /diverge do contrato/);

  const fixtureRoot = createVersionFixture('01.02.03\n');
  assert.throws(
    () => validateReleaseTag({ tag: 'gestao-uep-vegetais-v01.02.03', repoRoot: fixtureRoot }),
    /VERSION inválida: "01\.02\.03"/
  );
});

test('rejeita VERSION ausente com mensagem clara', () => {
  const fixtureRoot = createVersionFixture(undefined);
  assert.throws(
    () => validateReleaseTag({ tag: 'gestao-uep-vegetais-v1.0.0', repoRoot: fixtureRoot }),
    /Arquivo obrigatório ausente: VERSION/
  );
});

test('rejeita VERSION malformado ou vazio', () => {
  const malformedRoot = createVersionFixture('v0.1.9\n');
  assert.throws(
    () => validateReleaseTag({ tag: 'gestao-uep-vegetais-vv0.1.9', repoRoot: malformedRoot }),
    /VERSION inválida: "v0\.1\.9"/
  );

  const emptyRoot = createVersionFixture('');
  assert.throws(
    () => validateReleaseTag({ tag: 'gestao-uep-vegetais-v0.1.9', repoRoot: emptyRoot }),
    /VERSION inválida: <vazia>/
  );
});

test('readReleaseVersion aceita 0.1.9 sem quebra, com LF final e com CRLF final', () => {
  assert.equal(readReleaseVersion(createVersionFixture('0.1.9')), '0.1.9');
  assert.equal(readReleaseVersion(createVersionFixture('0.1.9\n')), '0.1.9');
  assert.equal(readReleaseVersion(createVersionFixture('0.1.9\r\n')), '0.1.9');
});

test('readReleaseVersion rejeita espaço interno, inicial ou final', () => {
  assert.throws(() => readReleaseVersion(createVersionFixture('0. 1. 9\n')), /VERSION inválida/);
  assert.throws(() => readReleaseVersion(createVersionFixture(' 0.1.9\n')), /VERSION inválida/);
  assert.throws(() => readReleaseVersion(createVersionFixture('0.1.9 \n')), /VERSION inválida/);
});

test('readReleaseVersion rejeita múltiplas linhas, arquivo vazio e arquivo ausente', () => {
  assert.throws(() => readReleaseVersion(createVersionFixture('0.1.9\n0.2.0\n')), /VERSION inválida/);
  assert.throws(() => readReleaseVersion(createVersionFixture('0.1.9\n\n')), /VERSION inválida/);
  assert.throws(() => readReleaseVersion(createVersionFixture('')), /VERSION inválida: <vazia>/);
  assert.throws(() => readReleaseVersion(createVersionFixture('\n')), /VERSION inválida: <vazia>/);
  assert.throws(() => readReleaseVersion(createVersionFixture(undefined)), /Arquivo obrigatório ausente: VERSION/);
});

test('valida tag correspondente a VERSION em fixture isolada', () => {
  const fixtureRoot = createVersionFixture('1.2.3\r\n');
  assert.deepEqual(
    validateReleaseTag({ tag: 'gestao-uep-vegetais-v1.2.3', repoRoot: fixtureRoot }),
    { valid: true, version: '1.2.3', tag: 'gestao-uep-vegetais-v1.2.3' }
  );
});
