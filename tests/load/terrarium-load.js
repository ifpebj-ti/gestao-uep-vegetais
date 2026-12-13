import http from 'k6/http';
import { check, group, sleep } from 'k6';

const baseUrl = normalizeUrl(__ENV.K6_BASE_URL || 'http://127.0.0.1:18080');
const backendUrl = normalizeUrl(__ENV.K6_BACKEND_URL || 'http://127.0.0.1:18081');
const authEnabled = parseBoolean(__ENV.K6_AUTHENTICATED, false);
const writeEnabled = parseBoolean(__ENV.K6_WRITE_ENABLED, false);
const vus = positiveIntegerStrict(__ENV.LOAD_VUS, 5, 'LOAD_VUS', 50);
const duration = validateDuration(__ENV.LOAD_DURATION || '1m');
const writeVus = Math.min(
  vus,
  positiveIntegerStrict(__ENV.K6_WRITE_VUS, Math.max(1, Math.ceil(vus / 2)), 'K6_WRITE_VUS', 50),
);
const writeSleepSeconds = positiveNumber(__ENV.K6_WRITE_SLEEP_SECONDS, 0.5, 'K6_WRITE_SLEEP_SECONDS');
const allowNonLocal = parseBoolean(__ENV.K6_ALLOW_NON_LOCAL, false);

assertSafeTarget(baseUrl);
assertSafeTarget(backendUrl);

const authPool = buildAuthPool();
// AuthController limita login a 10 req/15min por e-mail e 30 req/15min por IP.
// Reservamos folga para o preflight smoke e para o setup() da conta principal.
const maxSafeAuthIterations = computeSafeAuthIterations(authPool);
const requestedAuthIterations = positiveIntegerStrict(
  __ENV.K6_AUTH_ITERATIONS,
  Math.min(8, maxSafeAuthIterations),
  'K6_AUTH_ITERATIONS',
  24,
);
const authIterations = Math.min(requestedAuthIterations, maxSafeAuthIterations);
const authVus = Math.max(1, Math.min(vus, authPool.length || 1, authIterations));

const scenarios = {
  public_health: {
    executor: 'constant-vus',
    exec: 'publicHealthFlow',
    vus,
    duration,
    tags: { scenario: 'public_health' },
  },
};

const thresholds = {
  checks: ['rate>0.99'],
  http_req_failed: ['rate<0.01'],
  http_req_duration: ['p(95)<800', 'p(99)<1500'],
  'checks{scenario:public_health}': ['rate>0.99'],
  'http_req_failed{scenario:public_health}': ['rate<0.01'],
  'http_req_duration{scenario:public_health}': ['p(95)<500', 'p(99)<1000'],
  'http_reqs{scenario:public_health}': ['rate>1'],
};

if (authEnabled) {
  scenarios.institutional_auth = {
    executor: 'shared-iterations',
    exec: 'institutionalAuthFlow',
    vus: authVus,
    iterations: authIterations,
    maxDuration: duration,
    tags: { scenario: 'institutional_auth' },
  };
  thresholds['checks{scenario:institutional_auth}'] = ['rate>0.99'];
  thresholds['http_req_failed{scenario:institutional_auth}'] = ['rate<0.01'];
  thresholds['http_req_duration{scenario:institutional_auth}'] = ['p(95)<1000', 'p(99)<2000'];
  thresholds['http_reqs{scenario:institutional_auth}'] = ['rate>0.02'];

  scenarios.authenticated_read = {
    executor: 'constant-vus',
    exec: 'authenticatedReadFlow',
    vus,
    duration,
    tags: { scenario: 'authenticated_read' },
  };
  thresholds['checks{scenario:authenticated_read}'] = ['rate>0.99'];
  thresholds['http_req_failed{scenario:authenticated_read}'] = ['rate<0.01'];
  thresholds['http_req_duration{scenario:authenticated_read}'] = ['p(95)<800', 'p(99)<1500'];
  thresholds['http_reqs{scenario:authenticated_read}'] = ['rate>1'];

  if (writeEnabled) {
    scenarios.authorized_write = {
      executor: 'constant-vus',
      exec: 'authorizedWriteFlow',
      vus: writeVus,
      duration,
      tags: { scenario: 'authorized_write' },
    };
    thresholds['checks{scenario:authorized_write}'] = ['rate>0.99'];
    thresholds['http_req_failed{scenario:authorized_write}'] = ['rate<0.01'];
    thresholds['http_req_duration{scenario:authorized_write}'] = ['p(95)<1000', 'p(99)<2000'];
    thresholds['http_reqs{scenario:authorized_write}'] = ['rate>0.5'];
  }
}

export const options = {
  scenarios,
  thresholds,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function setup() {
  if (!authEnabled) {
    return { token: '' };
  }

  const email = __ENV.K6_USER_EMAIL || '';
  const password = __ENV.K6_USER_PASSWORD || '';
  if (!email || !password) {
    throw new Error('K6_USER_EMAIL e K6_USER_PASSWORD sao obrigatorios quando a autenticacao esta habilitada');
  }

  const csrfToken = fetchCsrfToken(false);
  if (!csrfToken) {
    throw new Error('Falha ao obter token CSRF durante o setup');
  }

  const loginResponse = http.post(
    `${baseUrl}/api/auth/login`,
    JSON.stringify({ email, senha: password }),
    {
      headers: {
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': csrfToken,
      },
      tags: { endpoint: 'setup_auth_login' },
    },
  );
  const token = safeJson(loginResponse, 'token');
  if (loginResponse.status !== 200 || typeof token !== 'string' || token.length === 0) {
    throw new Error(`Falha no login de setup (status HTTP ${loginResponse.status})`);
  }

  return { token };
}

export function publicHealthFlow() {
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
    const healthStatus = safeJson(response, 'status');
    check(response, {
      'backend health returns 200': (result) => result.status === 200,
      'backend health is UP': () => healthStatus === 'UP',
    });
  });
}

export function institutionalAuthFlow() {
  if (authPool.length === 0) {
    throw new Error('Nenhuma credencial descartavel configurada para o cenario institutional_auth');
  }

  const account = authPool[__ITER % authPool.length];
  group('institutional auth', () => {
    const csrfToken = fetchCsrfToken(true);
    if (!csrfToken) {
      return;
    }

    const loginResponse = http.post(
      `${baseUrl}/api/auth/login`,
      JSON.stringify({ email: account.email, senha: account.password }),
      {
        headers: {
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': csrfToken,
        },
        tags: { endpoint: 'auth_login' },
      },
    );
    const token = safeJson(loginResponse, 'token');
    check(loginResponse, {
      'institutional login returns 200': (response) => response.status === 200,
      'institutional login returns a token': () => typeof token === 'string' && token.length > 0,
    });

    if (typeof token !== 'string' || token.length === 0) {
      return;
    }

    const meResponse = http.get(`${baseUrl}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      tags: { endpoint: 'auth_me' },
    });
    const meEmail = safeJson(meResponse, 'email');
    check(meResponse, {
      'auth me returns 200': (response) => response.status === 200,
      'auth me returns email': () => typeof meEmail === 'string' && meEmail.length > 0,
    });
  });
}

export function authenticatedReadFlow(data) {
  const headers = {
    Authorization: `Bearer ${data.token}`,
    'Content-Type': 'application/json',
  };

  group('authenticated read', () => {
    const response = http.get(`${baseUrl}/api/canteiros`, {
      headers,
      tags: { endpoint: 'canteiros_list' },
    });
    const body = safeJson(response);
    check(response, {
      'canteiros list returns 200': (result) => result.status === 200,
      'canteiros list is an array': () => Array.isArray(body),
    });
  });
}

export function authorizedWriteFlow(data) {
  group('authorized write', () => {
    // O cookie jar padrao do k6 e reiniciado a cada iteracao; buscamos o CSRF
    // nesta mesma iteracao para manter o cookie XSRF-TOKEN alinhado ao header.
    const csrfToken = fetchCsrfToken(true);
    if (!csrfToken) {
      return;
    }

    const headers = {
      Authorization: `Bearer ${data.token}`,
      'Content-Type': 'application/json',
      'X-XSRF-TOKEN': csrfToken,
    };

    const payload = {
      codigo: buildSyntheticCode(),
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

    const createResponse = http.post(
      `${baseUrl}/api/canteiros`,
      JSON.stringify(payload),
      { headers, tags: { endpoint: 'canteiros_create' } },
    );
    const createdId = safeJson(createResponse, 'id');
    const version = safeJson(createResponse, 'versao');
    check(createResponse, {
      'authorized create returns 201': (response) => response.status === 201,
      'authorized create returns an id': () => typeof createdId === 'string' && createdId.length > 0,
    });

    if (typeof createdId === 'string' && createdId.length > 0) {
      // O POST autenticado pode limpar/rotacionar o cookie XSRF-TOKEN;
      // renovamos o token e o cookie CSRF antes do DELETE.
      const deleteCsrfToken = fetchCsrfToken(true);
      if (!deleteCsrfToken) {
        return;
      }
      const deleteHeaders = {
        Authorization: `Bearer ${data.token}`,
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': deleteCsrfToken,
      };
      const versionQuery = Number.isInteger(version) ? `?versao=${version}` : '';
      const deleteResponse = http.del(
        `${baseUrl}/api/canteiros/${encodeURIComponent(createdId)}${versionQuery}`,
        null,
        {
          headers: deleteHeaders,
          tags: { endpoint: 'canteiros_cleanup' },
        },
      );
      check(deleteResponse, {
        'synthetic canteiro cleanup returns 204': (response) => response.status === 204,
      });
    }
  });

  sleep(writeSleepSeconds);
}

function fetchCsrfToken(recordChecks) {
  const csrfResponse = http.get(`${baseUrl}/api/auth/csrf`, {
    tags: { endpoint: 'auth_csrf' },
  });
  const csrfToken = safeJson(csrfResponse, 'token');
  if (recordChecks) {
    check(csrfResponse, {
      'csrf returns 200': (response) => response.status === 200,
      'csrf token is present': () => typeof csrfToken === 'string' && csrfToken.length > 0,
    });
  }
  return typeof csrfToken === 'string' && csrfToken.length > 0 ? csrfToken : '';
}

function safeJson(response, selector) {
  if (!response || typeof response.body !== 'string' || response.body.length === 0) {
    return null;
  }
  try {
    return selector === undefined ? response.json() : response.json(selector);
  } catch (_error) {
    return null;
  }
}

function buildSyntheticCode() {
  const timePart = (Date.now() % 1679616).toString(36);
  const randPart = Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
  return `k6-v${__VU}-i${__ITER}-${timePart}${randPart}`.slice(0, 32);
}

function buildAuthPool() {
  const pool = [];
  for (let index = 1; index <= 10; index += 1) {
    const email = __ENV[`K6_AUTH_POOL_EMAIL_${index}`] || '';
    const password = __ENV[`K6_AUTH_POOL_PASSWORD_${index}`] || '';
    if (email && password) {
      pool.push({ email, password, dedicated: true });
    }
  }
  if (pool.length === 0 && __ENV.K6_USER_EMAIL && __ENV.K6_USER_PASSWORD) {
    pool.push({
      email: __ENV.K6_USER_EMAIL,
      password: __ENV.K6_USER_PASSWORD,
      dedicated: false,
    });
  }
  return pool;
}

function computeSafeAuthIterations(pool) {
  if (pool.length === 0) {
    return 1;
  }
  const perAccountBudget = pool.every((entry) => entry.dedicated) ? 8 : 6;
  return Math.max(1, Math.min(24, pool.length * perAccountBudget));
}

export function handleSummary(data) {
  const resultDirectory = __ENV.K6_RESULT_DIR || '.';
  const metrics = {};
  const thresholdResults = {};

  Object.entries(data.metrics || {}).forEach(([name, metric]) => {
    metrics[name] = { values: metric.values };
    if (metric.thresholds) {
      thresholdResults[name] = metric.thresholds;
    }
  });

  const activeScenarios = Object.keys(scenarios);
  const scenarioSummary = {};
  activeScenarios.forEach((name) => {
    scenarioSummary[name] = {
      http_reqs: data.metrics[`http_reqs{scenario:${name}}`]?.values || {},
      http_req_duration: data.metrics[`http_req_duration{scenario:${name}}`]?.values || {},
      http_req_failed: data.metrics[`http_req_failed{scenario:${name}}`]?.values || {},
      checks: data.metrics[`checks{scenario:${name}}`]?.values || {},
    };
  });

  const summary = {
    generatedAt: new Date().toISOString(),
    methodology: {
      environment: 'Disposable local/CI Docker Compose homologation stack (isolated network, volume and credentials)',
      scenarios: activeScenarios,
      authStrategy: 'JWT acquired once in setup() for read/write VUs; dedicated disposable account pool for institutional_auth within backend rate limits (10/15m per email, 30/15m per IP)',
      csrfStrategy: 'Fresh GET /api/auth/csrf before each mutating request (POST and DELETE), preserving XSRF-TOKEN cookie and X-XSRF-TOKEN header',
      writeCleanup: 'Synthetic k6-* records deactivated via DELETE in the same iteration; disposable DB volume destroyed at teardown',
    },
    limitations: [
      'Results measure an isolated disposable Docker environment (local host or single GitHub Actions runner) and do not prove production capacity.',
      'DELETE /api/canteiros/{id} performs logical deactivation (soft-delete); full persistence cleanup depends on destroying the disposable Compose volume.',
      'institutional_auth iterations are bounded to respect the real application rate limit without weakening production security controls.',
    ],
    configuration: {
      vus,
      writeVus: writeEnabled && authEnabled ? writeVus : 0,
      authVus: authEnabled ? authVus : 0,
      authIterations: authEnabled ? authIterations : 0,
      authPoolSize: authPool.length,
      duration,
      authenticated: authEnabled,
      writeEnabled: authEnabled && writeEnabled,
      writeSleepSeconds,
    },
    scenarios: scenarioSummary,
    thresholds: thresholdResults,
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
  const reqsMetric = summary.metrics.http_reqs?.values || {};

  const lines = [
    '# Terrarium k6 Load Test Summary',
    '',
    '## Configuration',
    '',
    `- Generated at: ${summary.generatedAt}`,
    `- VUs (public_health / authenticated_read): ${summary.configuration.vus}`,
    `- Write VUs (authorized_write): ${summary.configuration.writeVus}`,
    `- Auth pool / iterations (institutional_auth): ${summary.configuration.authPoolSize} accounts / ${summary.configuration.authIterations} iterations`,
    `- Duration: ${summary.configuration.duration}`,
    `- Authenticated flows: ${summary.configuration.authenticated}`,
    `- Authorized writes enabled: ${summary.configuration.writeEnabled}`,
    '',
    '## Methodology',
    '',
    `- Environment: ${summary.methodology.environment}`,
    `- Scenarios: ${summary.methodology.scenarios.join(', ')}`,
    `- Auth strategy: ${summary.methodology.authStrategy}`,
    `- CSRF strategy: ${summary.methodology.csrfStrategy}`,
    `- Cleanup: ${summary.methodology.writeCleanup}`,
    '',
    '## Global Metrics',
    '',
    `- Total HTTP requests: ${reqsMetric.count ?? 'n/a'} (${formatNumber(reqsMetric.rate)} req/s)`,
    `- HTTP duration avg / p95 / p99 / max: ${formatNumber(durationMetric.avg)} / ${formatNumber(durationMetric['p(95)'])} / ${formatNumber(durationMetric['p(99)'])} / ${formatNumber(durationMetric.max)} ms`,
    `- HTTP failed rate: ${formatNumber(failedMetric.rate, 4)}`,
    `- Checks rate: ${formatNumber(checksMetric.rate, 4)}`,
    '',
    '## Scenario Breakdown',
    '',
    '| Scenario | Requests | Throughput (req/s) | p95 (ms) | p99 (ms) | Error rate | Checks rate |',
    '|---|---:|---:|---:|---:|---:|---:|',
  ];

  Object.entries(summary.scenarios).forEach(([name, stats]) => {
    lines.push(
      `| ${name} | ${stats.http_reqs.count ?? 'n/a'} | ${formatNumber(stats.http_reqs.rate)} | ${formatNumber(stats.http_req_duration['p(95)'])} | ${formatNumber(stats.http_req_duration['p(99)'])} | ${formatNumber(stats.http_req_failed.rate, 4)} | ${formatNumber(stats.checks.rate, 4)} |`,
    );
  });

  lines.push('', '## Thresholds', '');
  Object.entries(summary.thresholds).forEach(([metricName, rules]) => {
    Object.entries(rules).forEach(([expression, result]) => {
      const status = result && result.ok ? 'PASS' : 'FAIL';
      lines.push(`- [${status}] \`${metricName}\`: \`${expression}\``);
    });
  });

  lines.push('', '## Limitations', '');
  summary.limitations.forEach((item) => {
    lines.push(`- ${item}`);
  });

  lines.push(
    '',
    'The report intentionally excludes request bodies, headers, cookies, tokens and credentials.',
    '',
  );

  return lines.join('\n');
}

function formatNumber(value, digits = 2) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : 'n/a';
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

function positiveIntegerStrict(value, fallback, name, max) {
  if (value === undefined || value === '') {
    return fallback;
  }
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new Error(`${name} deve ser um inteiro positivo`);
  }
  const parsed = Number.parseInt(value, 10);
  if (max !== undefined && parsed > max) {
    throw new Error(`${name} excede o limite maximo permitido (${max})`);
  }
  return parsed;
}

function positiveNumber(value, fallback, name) {
  if (value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${name} deve ser um numero nao negativo`);
  }
  return parsed;
}

function validateDuration(value) {
  const match = /^([1-9][0-9]*)(s|m)$/.exec(value);
  if (!match) {
    throw new Error('LOAD_DURATION deve usar segundos ou minutos, por exemplo 60s ou 5m');
  }
  const amount = Number.parseInt(match[1], 10);
  const seconds = match[2] === 'm' ? amount * 60 : amount;
  if (seconds > 600) {
    throw new Error('LOAD_DURATION excede o limite maximo permitido de 600 segundos');
  }
  return value;
}
