import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const script = path.resolve('.github/scripts/coverage-summary.mjs');

function fixtureDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-summary-'));
}

function writeFixtures(directory, backendCovered = 8, backendMissed = 2, frontendCovered = 9, frontendTotal = 10) {
  const backend = path.join(directory, 'jacoco.xml');
  const frontend = path.join(directory, 'coverage-summary.json');
  const output = path.join(directory, 'summary.md');
  fs.writeFileSync(backend, `<report><counter type="LINE" missed="${backendMissed}" covered="${backendCovered}"/></report>`);
  fs.writeFileSync(frontend, JSON.stringify({ total: { lines: { covered: frontendCovered, total: frontendTotal, pct: (frontendCovered / frontendTotal) * 100 } } }));
  return { backend, frontend, output };
}

test('gera resumo e aprova relatórios acima dos gates', () => {
  const directory = fixtureDirectory();
  const files = writeFixtures(directory);
  execFileSync(process.execPath, [script, '--backend', files.backend, '--frontend', files.frontend, '--output', files.output, '--min-backend', '80', '--min-frontend', '80'], { stdio: 'pipe' });
  const summary = fs.readFileSync(files.output, 'utf8');
  assert.match(summary, /Backend \(JaCoCo\).*PASS/);
  assert.match(summary, /Frontend \(Vitest\/V8\).*PASS/);
  assert.match(summary, /PASS/);
});

test('falha quando uma área fica abaixo do gate', () => {
  const directory = fixtureDirectory();
  const files = writeFixtures(directory, 7, 3, 9, 10);
  assert.throws(() => execFileSync(process.execPath, [script, '--backend', files.backend, '--frontend', files.frontend, '--output', files.output, '--min-backend', '80', '--min-frontend', '80'], { stdio: 'pipe' }));
  assert.match(fs.readFileSync(files.output, 'utf8'), /Resultado geral:\*\* FAIL/);
});

test('agrega linhas do formato Istanbul produzido pelo reporter V8', () => {
  const directory = fixtureDirectory();
  const backend = path.join(directory, 'jacoco.xml');
  const frontend = path.join(directory, 'coverage-final.json');
  const output = path.join(directory, 'summary.md');
  fs.writeFileSync(backend, '<report><counter type="LINE" missed="0" covered="2"/></report>');
  fs.writeFileSync(frontend, JSON.stringify({
    'src/example.ts': {
      path: 'src/example.ts',
      statementMap: {
        '0': { start: { line: 1 }, end: { line: 1 } },
        '1': { start: { line: 2 }, end: { line: 2 } },
        '2': { start: { line: 2 }, end: { line: 2 } },
      },
      s: { '0': 1, '1': 0, '2': 0 },
    },
  }));
  execFileSync(process.execPath, [script, '--backend', backend, '--frontend', frontend, '--output', output, '--min-backend', '80', '--min-frontend', '50'], { stdio: 'pipe' });
  assert.match(fs.readFileSync(output, 'utf8'), /Frontend \(Vitest\/V8\).*50\.00%.*PASS/);
});
