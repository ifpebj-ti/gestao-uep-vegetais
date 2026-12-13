import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const INSPECTABLE_EXTENSIONS = new Set(['.js', '.mjs', '.html', '.css']);

/**
 * Configuracoes publicas explicitamente permitidas no bundle de producao.
 * Nenhuma delas constitui segredo ou credencial privada.
 */
export const ALLOWED_PUBLIC_BUNDLE_ITEMS = Object.freeze([
  'VITE_GOOGLE_CLIENT_ID (*.apps.googleusercontent.com — identificador publico OAuth 2.0 Web)',
  'VITE_API_URL (caminho/URL base publica da API)',
  'Rotulos institucionais genericos nao pessoais (ex.: Terrarium, IFPE Campus Belo Jardim)',
]);

export const FORBIDDEN_BUNDLE_RULES = Object.freeze([
  {
    id: 'institutional-email',
    description: 'E-mail institucional ou conta de demonstracao IFPE exposta no bundle',
    pattern: /\b[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)*ifpe\.edu\.br\b/gi,
  },
  {
    id: 'demo-codes-and-local-auth',
    description: 'Codigo de demonstracao, conta de teste ou bypass de autenticacao local',
    pattern:
      /\b(?:AGRO-459|FRUT-102|alunoteste|professorteste|admteste|local-admin-|local-prof-|local-aluno-|mockAuthDev|VITE_ENABLE_LOCAL_AUTH)\b/g,
  },
  {
    id: 'operational-seeds-and-predictable-ids',
    description: 'Seed operacional ou identificador previsivel proibido no bundle',
    pattern:
      /\b(?:SEED_VINCULOS|SEED_TURMAS|SEED_TAREFAS|turma-agro-2026-1|turma-frut-2026-1|hist-seed-1|hist-seed-2|col-0[1-9]|col-10)\b/g,
  },
  {
    id: 'personal-operational-names',
    description: 'Nome pessoal operacional identificado na auditoria exposto no bundle',
    pattern:
      /\b(?:George\s+Guimar[ãa]es|George\s+Henrique|Carla\s+Mendes|Daniela\s+Gusm[ãa]o|Ana\s+Beatriz\s+Souza|Roberto\s+Almeida)\b/gi,
  },
  {
    id: 'domain-role-promotion',
    description: 'Regra cliente proibida de promocao/derivacao de papel por dominio',
    pattern: /\b(?:ACADEMIC_DOMAINS|identifyRoleByEmail)\b/g,
  },
  {
    id: 'secrets-and-credentials',
    description: 'Segredo, chave privada, hash de senha ou credencial privada no bundle',
    pattern:
      /(?:-----BEGIN\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY-----|GOCSPX-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|\bclient_secret\b|\bJWT_SECRET\b|\bADMIN_BOOTSTRAP_PASSWORD\b|\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53})/g,
  },
]);

function collectBundleFiles(dirPath) {
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectBundleFiles(fullPath));
    } else if (entry.isFile() && INSPECTABLE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

export function scanBundleContent(relativePath, content) {
  const violations = [];

  for (const rule of FORBIDDEN_BUNDLE_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    const matchedValues = new Set();
    let match;
    while ((match = regex.exec(content)) !== null) {
      matchedValues.add(match[0]);
      if (matchedValues.size >= 5) {
        break;
      }
    }

    if (matchedValues.size > 0) {
      violations.push({
        file: relativePath,
        ruleId: rule.id,
        description: rule.description,
        samples: Array.from(matchedValues),
      });
    }
  }

  return violations;
}

export function inspectFrontendBundle(distDir) {
  const resolvedDist = path.resolve(distDir);
  if (!fs.existsSync(resolvedDist) || !fs.statSync(resolvedDist).isDirectory()) {
    throw new Error(`Diretorio de build ausente: ${resolvedDist}. Execute npm run build antes do gate.`);
  }

  const files = collectBundleFiles(resolvedDist);
  const jsFiles = files.filter((file) => file.endsWith('.js') || file.endsWith('.mjs'));
  if (jsFiles.length === 0) {
    throw new Error(`Nenhum arquivo JavaScript compilado encontrado em: ${resolvedDist}`);
  }

  const violations = [];
  for (const filePath of files) {
    const relativePath = path.relative(resolvedDist, filePath).replace(/\\/g, '/');
    const content = fs.readFileSync(filePath, 'utf8');
    violations.push(...scanBundleContent(relativePath, content));
  }

  return {
    valid: violations.length === 0,
    distDir: resolvedDist,
    scannedFiles: files.length,
    jsFiles: jsFiles.length,
    violations,
  };
}

function runCli() {
  const customDist = process.argv[2];
  const targetDist = customDist
    ? path.resolve(customDist)
    : path.resolve(process.cwd(), 'frontend', 'dist');

  try {
    const result = inspectFrontendBundle(targetDist);
    if (!result.valid) {
      console.error(
        `Frontend bundle security gate failed (${result.violations.length} violation(s) across ${result.scannedFiles} file(s)):`
      );
      for (const violation of result.violations) {
        console.error(
          `- [${violation.ruleId}] ${violation.file}: ${violation.description} (amostras: ${violation.samples.join(', ')})`
        );
      }
      process.exitCode = 1;
      return;
    }

    console.log(
      `Frontend bundle security gate passed (${result.scannedFiles} file(s), ${result.jsFiles} JS bundle(s) verified).`
    );
  } catch (error) {
    console.error(`Frontend bundle security gate failed: ${error.message}`);
    process.exitCode = 1;
  }
}

const scriptPath = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : null;

if (scriptPath === import.meta.url || fileURLToPath(import.meta.url) === process.argv[1]) {
  runCli();
}
