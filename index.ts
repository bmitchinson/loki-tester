/**
 * Loki Tester - Bun HTTP server with a configurable test endpoint
 *
 * What this does:
 * - Starts a Bun server
 * - Exposes a GET endpoint (configurable) that:
 *    - Sends a log to Grafana Loki using pino + pino-loki
 *    - Returns an HTML page saying "Log sent"
 *
 * Dependencies (install before running):
 *   bun add pino pino-loki
 *
 * Useful environment variables:
 *   - PORT                (default: 3000)          - server port
 *   - HOST                (default: 0.0.0.0)       - server hostname to bind
 *   - LOKI_HOST           (default: http://localhost:3100) - Loki base URL (no /loki/api/v1/push needed)
 *   - LOKI_URL            (fallback if LOKI_HOST not set)  - Same as LOKI_HOST
 *   - LOKI_BASIC_AUTH     (optional)                - "username:password" for basic auth
 *   - LOG_LEVEL           (default: info)           - pino log level
 *   - LOKI_TEST_PATH      (default: /loki-test)     - path for the test endpoint
 *   - TEST_PATH           (fallback for LOKI_TEST_PATH)
 */

import pino from 'pino';

// Resolve configuration from environment (using Bun.env to avoid Node typings)
const PORT = Number(Bun.env.PORT ?? 3000);
const HOST = Bun.env.HOST ?? '0.0.0.0';
const LOKI_HOST = 'https://loki.mitchinson.dev';
const LOG_LEVEL = Bun.env.LOG_LEVEL ?? 'info';
const TEST_PATH_RAW =
  Bun.env.LOKI_TEST_PATH ?? Bun.env.TEST_PATH ?? '/loki-test';

function ensureLeadingSlash(path: string): string {
  if (!path.startsWith('/')) return `/${path}`;
  return path;
}
function normalizePath(path: string): string {
  // remove trailing slashes except for the root path
  const normalized = path.replace(/\/+$/, '');
  return normalized === '' ? '/' : normalized;
}

const TEST_PATH = normalizePath(ensureLeadingSlash(TEST_PATH_RAW));

// Configure pino with pino-loki transport
const transport = pino.transport({
  target: 'pino-loki',
  options: {
    host: LOKI_HOST,
    basicAuth: {
      username: 'user',
      password: 'PASSWORD',
    },
    // Send quickly so the log appears promptly while testing
    batching: true,
    interval: 1,
    timeout: 5000,
    replaceTimestamp: true,
    labels: {
      app: 'loki-tester',
      service: 'loki-tester',
    },
  },
});

const logger = pino(
  {
    level: LOG_LEVEL,
    // keep base minimal; Loki will get our custom fields below
    base: { app: 'loki-tester' },
  },
  transport,
);

function html(content: string): Response {
  return new Response(
    `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>loki-tester</title>
<style>
  :root { color-scheme: light dark; }
  body { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", "Apple Color Emoji", "Segoe UI Emoji"; margin: 2rem; line-height: 1.5; }
  code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }
  a { color: inherit; }
  .muted { opacity: 0.7; }
</style>
<body>
${content}
</body>
</html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

function rootPage(origin: string): Response {
  const testUrl = `${origin}${TEST_PATH === '/' ? '' : TEST_PATH}`;
  return html(`
  <h1>loki-tester</h1>
  <p>Use this endpoint to test your Grafana Loki instance.</p>
  <ol>
    <li>Ensure your Loki is reachable at <code>${LOKI_HOST}</code>.</li>
    <li>Visit the test URL to send a log: <a href="${testUrl}"><code>${testUrl}</code></a></li>
  </ol>

  <h2>Current Config</h2>
  <pre><code>HOST=${HOST}
PORT=${PORT}
LOKI_HOST=${LOKI_HOST}
LOKI_BASIC_AUTH=${LOKI_BASIC_AUTH ? '(set)' : '(not set)'}
LOG_LEVEL=${LOG_LEVEL}
LOKI_TEST_PATH=${TEST_PATH}
</code></pre>

  <p class="muted">Tip: override with environment variables as needed.</p>
  `);
}

function getClientIp(req: Request): string | undefined {
  const xfwd = req.headers.get('x-forwarded-for');
  if (xfwd) {
    // In case of multiple IPs, take the first one
    return xfwd.split(',')[0]?.trim();
  }
  return req.headers.get('x-real-ip') ?? undefined;
}

const server = Bun.serve({
  hostname: HOST,
  port: PORT,
  fetch: async (req: Request) => {
    const url = new URL(req.url);
    const path = normalizePath(url.pathname);

    if (req.method === 'GET' && path === TEST_PATH) {
      // Send the test log to Loki
      const clientIp = getClientIp(req);
      const userAgent = req.headers.get('user-agent') ?? undefined;

      logger.info(
        {
          event: 'loki_test_hit',
          test: true,
          path,
          url: url.toString(),
          ip: clientIp,
          ua: userAgent,
          ts: Date.now(),
        },
        'Loki test endpoint visited',
      );

      // Return a simple HTML confirmation
      return html(`
        <h1>Log sent</h1>
        <p>A log entry was sent to your Loki instance at <code>${LOKI_HOST}</code>.</p>
        <p class="muted">Check your Loki or Grafana Explore to see it appear shortly.</p>
        <p><a href="/">Back to home</a></p>
      `);
    }

    if (req.method === 'GET' && path === '/') {
      const origin = `${url.protocol}//${url.host}`;
      return rootPage(origin);
    }

    return new Response('Not Found', { status: 404 });
  },
});

const address =
  server.hostname === '0.0.0.0' || server.hostname === '::'
    ? 'localhost'
    : server.hostname;

console.log(
  `[loki-tester] Listening on http://${address}:${server.port}  |  Test URL: ${TEST_PATH}`,
);
console.log(`[loki-tester] Loki host: ${LOKI_HOST}`);
