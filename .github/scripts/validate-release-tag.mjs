#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { isValidReleaseVersion } from './validate-release-version.mjs';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TAG_PREFIX = 'gestao-uep-vegetais-v';

export function readReleaseVersion(repoRoot = DEFAULT_ROOT) {
  const versionPath = path.join(path.resolve(repoRoot), 'VERSION');
  if (!fs.existsSync(versionPath)) {
    throw new Error('Arquivo obrigatório ausente: VERSION');
  }

  const version = fs.readFileSync(versionPath, 'utf8').replace(/\r?\n$/, '');
  if (version.length === 0) {
    throw new Error('VERSION inválida: <vazia>');
  }
  if (/\s/.test(version) || !isValidReleaseVersion(version)) {
    throw new Error(`VERSION inválida: ${JSON.stringify(version)}`);
  }

  return version;
}

export function validateReleaseTag({
  tag = process.env.GITHUB_REF_NAME,
  repoRoot = DEFAULT_ROOT,
} = {}) {
  const version = readReleaseVersion(repoRoot);

  if (typeof tag !== 'string' || tag.length === 0) {
    throw new Error('GITHUB_REF_NAME não foi informado para validar uma release.');
  }

  const expected = `${TAG_PREFIX}${version}`;
  if (tag !== expected) {
    throw new Error(`Tag ${JSON.stringify(tag)} diverge do contrato: esperado ${expected}.`);
  }

  return { valid: true, version, tag };
}

function runCli() {
  try {
    const result = validateReleaseTag();
    console.log(`Tag de release válida: ${result.tag}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

const scriptPath = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : null;

if (scriptPath === import.meta.url || fileURLToPath(import.meta.url) === process.argv[1]) {
  runCli();
}
