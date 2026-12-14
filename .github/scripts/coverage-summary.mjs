#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

function argument(name, fallback = undefined) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function requiredPath(name) {
  const value = argument(name);
  if (!value) {
    throw new Error(`Argumento obrigatório ausente: ${name}`);
  }
  return value;
}

function percentage(covered, total) {
  return total === 0 ? 0 : (covered / total) * 100;
}

function readJacocoLines(file) {
  const xml = fs.readFileSync(file, 'utf8');
  const counters = [...xml.matchAll(/<counter\s+type="LINE"\s+missed="(\d+)"\s+covered="(\d+)"\s*\/>/g)];
  const counter = counters.at(-1);
  if (!counter) {
    throw new Error(`Relatório JaCoCo sem contador LINE: ${file}`);
  }
  const missed = Number(counter[1]);
  const covered = Number(counter[2]);
  return { covered, total: missed + covered, percent: percentage(covered, missed + covered) };
}

function readVitestLines(file) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  const lines = report.total?.lines;
  if (lines && typeof lines.covered === 'number' && typeof lines.total === 'number') {
    return { covered: lines.covered, total: lines.total, percent: percentage(lines.covered, lines.total) };
  }

  // O reporter JSON do Vitest/V8 produz coverage-final.json no formato
  // Istanbul. Nesse formato a cobertura de linhas é reconstruída a partir da
  // primeira ocorrência de cada linha no statementMap.
  const lineHits = new Map();
  for (const entry of Object.values(report)) {
    if (!entry?.statementMap || !entry?.s) continue;
    for (const [statementId, location] of Object.entries(entry.statementMap)) {
      const line = location.start?.line;
      if (typeof line !== 'number') continue;
      const key = `${entry.path ?? ''}:${line}`;
      lineHits.set(key, Math.max(lineHits.get(key) ?? 0, Number(entry.s[statementId] ?? 0)));
    }
  }
  if (lineHits.size === 0) {
    throw new Error(`Relatório Vitest sem total.lines ou dados Istanbul: ${file}`);
  }
  const covered = [...lineHits.values()].filter((hits) => hits > 0).length;
  return { covered, total: lineHits.size, percent: percentage(covered, lineHits.size) };
}

function parseMinimum(name) {
  const value = Number(argument(name));
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${name} deve ser um percentual entre 0 e 100`);
  }
  return value;
}

function row(label, result, minimum) {
  const status = result.percent + 1e-9 >= minimum ? 'PASS' : 'FAIL';
  return `| ${label} | ${result.percent.toFixed(2)}% | ${result.covered} / ${result.total} | ${minimum.toFixed(2)}% | ${status} |`;
}

const backendFile = requiredPath('--backend');
const frontendFile = requiredPath('--frontend');
const outputFile = requiredPath('--output');
const backendMinimum = parseMinimum('--min-backend');
const frontendMinimum = parseMinimum('--min-frontend');

const backend = readJacocoLines(backendFile);
const frontend = readVitestLines(frontendFile);
const passed = backend.percent + 1e-9 >= backendMinimum && frontend.percent + 1e-9 >= frontendMinimum;
const markdown = [
  '# Coverage summary',
  '',
  'Relatório gerado pelo gate versionado da CI. Os percentuais abaixo são lidos diretamente dos relatórios JaCoCo e Vitest desta execução.',
  '',
  '| Área | Linhas cobertas | Cobertas / total | Gate mínimo | Resultado |',
  '| --- | ---: | ---: | ---: | --- |',
  row('Backend (JaCoCo)', backend, backendMinimum),
  row('Frontend (Vitest/V8)', frontend, frontendMinimum),
  '',
  `**Resultado geral:** ${passed ? 'PASS' : 'FAIL'}`,
  '',
  'Este resumo não substitui os relatórios HTML/JSON detalhados publicados pelos jobs de backend e frontend.',
  '',
].join('\n');

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, markdown, 'utf8');

const stepSummary = process.env.GITHUB_STEP_SUMMARY;
if (stepSummary) {
  fs.appendFileSync(stepSummary, `${markdown}\n`, 'utf8');
}

if (!passed) {
  console.error(markdown);
  process.exitCode = 1;
} else {
  console.log(markdown);
}
