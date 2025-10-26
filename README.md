# loki-tester

A tiny Bun app that exposes a GET endpoint to test your Grafana Loki instance. Visiting the endpoint returns a small HTML page saying "Log sent" and emits a log to Loki using `pino` + `pino-loki`.

## Install

```bash
bun install
bun add pino pino-loki
```

## Run

```bash
# Default: binds 0.0.0.0:3000 and uses http://localhost:3100 as Loki host
bun run index.ts
```

## Configure

Set any of these environment variables to point at your Loki and customize the test endpoint:

- `LOKI_HOST` or `LOKI_URL` — Loki base URL (e.g., `http://localhost:3100`)
- `LOKI_BASIC_AUTH` — Optional, `"username:password"` for basic auth
- `LOKI_TEST_PATH` or `TEST_PATH` — Path for the test endpoint (default: `/loki-test`)
- `PORT` — Server port (default: `3000`)
- `HOST` — Hostname to bind (default: `0.0.0.0`)
- `LOG_LEVEL` — pino log level (default: `info`)

Example:

```bash
LOKI_HOST=http://localhost:3100 \
LOKI_BASIC_AUTH="user:pass" \
LOKI_TEST_PATH=/my-loki-test \
PORT=4000 \
bun run index.ts
```

## Test your Loki

- Visit the test URL printed on startup, or open:
  - `http://localhost:3000/loki-test` (or your custom `LOKI_TEST_PATH` and `PORT`)
- You should see an HTML page with “Log sent”.
- Then check Grafana Explore or Loki for the emitted log line.

### What gets logged

- Message: `Loki test endpoint visited`
- Labels: `app=loki-tester`, `service=loki-tester`
- Fields include: `event=loki_test_hit`, `test=true`, `path`, `url`, `ip`, `ua`, `ts`

## Troubleshooting

- Ensure your Loki base URL is reachable from this app (`LOKI_HOST`).
- If Loki requires auth, set `LOKI_BASIC_AUTH`.
- Increase verbosity with `LOG_LEVEL=debug`.

This project was created using `bun init` in bun v1.2.20. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.
