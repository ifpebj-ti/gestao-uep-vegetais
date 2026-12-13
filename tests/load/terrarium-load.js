import http from 'k6/http';
import { check, group } from 'k6';

const baseUrl = normalizeUrl(__ENV.K6_BASE_URL || 'http://127.0.0.1:18080');
const backendUrl = normalizeUrl(__ENV.K6_BACKEND_URL || 'http://127.0.0.1:18081');
const authEnabled = parseBoolean(__ENV.K6_AUTHENTICATED, false);
const writeEnabled = parseBoolean(__ENV.K6_WRITE_ENABLED, false);
const writeEvery = positiveInteger(__ENV.K6_WRITE_EVERY, 10);
const vus = positiveInteger(__ENV.K6_VUS, 5);
const duration = __ENV.K6_DURATION || '1m';
const allowNonLocal = parseBoolean(__ENV.K6_ALLOW_NON_LOCAL, false);

assertSafeTarget(baseUrl);
assertSafeTarget(backendUrl);

export const options = {
  vus,
  duration,
  thresholds: {
    checks: ['rate>0.99'],
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800', 'p(99)<1500'],
  },
};

let sessionToken = '';

export default function loadCriticalFlows() {
  group('frontend shell', () => {
    const response = http.get(`${baseUrl}/`, {
      tags: { endpoint: 'frontend_shell' },
    });
    check(response, {
      'frontend shell returns 200': (result) => result.status === 200,
    });
  });

  group('backend health', () => {
    const response = http.get(`${backendUrl}/actuator/health`, {
      tags: { endpoint: 'backend_health' },
    });
    check(response, {
      'backend health returns 200': (result) => result.status === 200,
      'backend health is UP': (result) => result.json('status') === 'UP',
    });
  });

  if (!authEnabled) {
    return;
  }

  const token = authenticate();
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  group('authenticated read', () => {
    const response = http.get(`${baseUrl}/api/canteiros`, {
      headers,
      tags: { endpoint: 'canteiros_list' },
    });
    check(response, {
      'canteiros list returns 200': (result) => result.status === 200,
      'canteiros list is an array': (result) => Array.isArray(result.json()),
    });
  });

  if (writeEnabled && ((__ITER + __VU) % writeEvery === 0)) {
    exerciseAuthorizedWrite(headers);
  }
}

function authenticate() {
  if (sessionToken) {
    return sessionToken;
  }

  const email = __ENV.K6_USER_EMAIL || '';
  const password = __ENV.K6_USER_PASSWORD || '';
  if (!email || !password) {
    throw new Error('K6_USER_EMAIL e K6_USER_PASSWORD sao obrigatorios quando a autenticacao esta habilitada');
  }

  const csrfResponse = http.get(`${baseUrl}/api/auth/csrf`, {
    tags: { endpoint: 'auth_csrf' },
  });
  const csrfToken = csrfResponse.json('token');
  check(csrfResponse, {
    'csrf returns 200': (response) => response.status === 200,
    'csrf token is present': () => typeof csrfToken === 'string' && csrfToken.length > 0,
  });

  const loginResponse = http.post(
    `${baseUrl}/api/auth/login`,
    JSON.stringify({ email, senha: password }),
    {
      headers: {
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': csrfToken,
      },
      tags: { endpoint: 'auth_login' },
    },
  );
  const token = loginResponse.json('token');
  check(loginResponse, {
    'institutional login returns 200': (response) => response.status === 200,
    'institutional login returns a token': () => typeof token === 'string' && token.length > 0,
  });

  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('O login de carga nao retornou um token');
  }
  sessionToken = token;
  return sessionToken;
}

function exerciseAuthorizedWrite(headers) {
  const suffix = `${__VU}-${__ITER}-${Date.now()}`.slice(-20);
  const payload = {
    codigo: `k6-${suffix}`,
    nome: 'Canteiro sintetico de carga k6',
    tipo: 'HORTALICA',
    setor: 'carga-k6',
    posicao: {
      x: 0,
      z: 0,
      largura: 1,
      comprimento: 1,
      rotacao: 0,
    },
  };

  group('authorized write', () => {
    const createResponse = http.post(
      `${baseUrl}/api/canteiros`,
      JSON.stringify(payload),
      { headers, tags: { endpoint: 'canteiros_create' } },
    );
    const createdId = createResponse.json('id');
    const version = createResponse.json('versao');
    check(createResponse, {
      'authorized create returns 201': (response) => response.status === 201,
      'authorized create returns an id': () => typeof createdId === 'string' && createdId.length > 0,
    });

    if (typeof createdId !== 'string' || createdId.length === 0) {
      return;
    }

    const versionQuery = Number.isInteger(version) ? `?versao=${version}` : '';
    const deleteResponse = http.del(`${baseUrl}/api/canteiros/${encodeURIComponent(createdId)}${versionQuery}`, null, {
      headers,
      tags: { endpoint: 'canteiros_cleanup' },
    });
    check(deleteResponse, {
      'synthetic canteiro cleanup returns 204': (response) => response.status === 204,
    });
  });
}

export function handleSummary(data) {
  const resultDirectory = __ENV.K6_RESULT_DIR || '.';
  const metrics = {};
  Object.entries(data.metrics).forEach(([name, metric]) => {
    metrics[name] = { values: metric.values };
  });

  const summary = {
    generatedAt: new Date().toISOString(),
    configuration: {
      vus,
      duration,
      authenticated: authEnabled,
      writeEnabled,
      writeEvery,
    },
    metrics,
  };

  return {
    [`${resultDirectory}/summary.json`]: JSON.stringify(summary, null, 2),
    [`${resultDirectory}/summary.md`]: renderMarkdownSummary(summary),
  };
}

function renderMarkdownSummary(summary) {
  const durationMetric = summary.metrics.http_req_duration?.values || {};
  const failedMetric = summary.metrics.http_req_failed?.values || {};
  const checksMetric = summary.metrics.checks?.values || {};
  return [
    '# Terrarium k6 load test',
    '',
    `- VUs: ${summary.configuration.vus}`,
    `- Duration: ${summary.configuration.duration}`,
    `- Authenticated flows: ${summary.configuration.authenticated}`,
    `- Authorized writes enabled: ${summary.configuration.writeEnabled}`,
    `- HTTP duration p95: ${durationMetric['p(95)'] ?? 'n/a'} ms`,
    `- HTTP duration p99: ${durationMetric['p(99)'] ?? 'n/a'} ms`,
    `- HTTP failed rate: ${failedMetric.rate ?? 'n/a'}`,
    `- Checks rate: ${checksMetric.rate ?? 'n/a'}`,
    '',
    'The report intentionally excludes request bodies, headers, tokens and credentials.',
    '',
  ].join('\n');
}

function normalizeUrl(value) {
  return value.replace(/\/$/, '');
}

function assertSafeTarget(value) {
  if (allowNonLocal) {
    return;
  }
  const localTarget = /^https?:\/\/(127\.0\.0\.1|localhost|frontend|backend)(:\d+)?$/;
  if (!localTarget.test(value)) {
    throw new Error('O teste de carga exige alvo local/homologacao; use K6_ALLOW_NON_LOCAL=true somente com aprovacao explicita');
  }
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }
  return value.toLowerCase() === 'true';
}

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value || '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
