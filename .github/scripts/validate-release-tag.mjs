#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
const tag = process.env.GITHUB_REF_NAME?.trim();
const expected = `gestao-uep-vegetais-v${version}`;

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error(`VERSION inválida: ${version || '<vazia>'}`);
}
if (!tag) {
  throw new Error('GITHUB_REF_NAME não foi informado para validar uma release.');
}
if (tag !== expected) {
  throw new Error(`Tag ${tag} diverge do contrato: esperado ${expected}.`);
}

console.log(`Tag de release válida: ${tag}`);
