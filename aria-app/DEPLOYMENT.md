# Deployment Notes

## Local container run

The default container and CI runners use CPU inference. Dependency installation sets `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` to avoid downloading optional CUDA binaries; this does not disable ONNX Runtime CPU support. GPU-enabled deployments require separate CUDA provisioning.

1. Copy `.env.example` to `.env` and set the required provider key.
2. Run `docker compose up --build` from `aria-app/`.
3. Open `http://localhost:8787/` for the built React application.
4. Verify liveness at `http://localhost:8787/api/health` and readiness at `http://localhost:8787/api/ready`.
5. Run the non-mutating API smoke check with `npm run check:api`.

## SQLite backup

Create a consistent, integrity-checked backup of the local SQLite database before upgrades or migration work:

```bash
npm run backup:sqlite
```

Backups are written to the ignored `backups/` directory. To choose a specific output path, set `SQLITE_BACKUP_PATH`; to choose a directory while retaining timestamped filenames, set `SQLITE_BACKUP_DIR`. The command refuses to overwrite an existing backup and runs SQLite integrity verification before reporting success.

The default container uses SQLite with the `/app/data` volume. Do not commit `.env` or provider keys.
Set `DATABASE_ENGINE=sqlite` explicitly for the local runtime. PostgreSQL can be selected only with `DATABASE_ENGINE=postgres`, a migrated schema, and a valid `DATABASE_URL`; the application fails fast for unsupported runtime values instead of silently falling back to SQLite.

### Mastra storage

Embedded Mastra uses a separate durable store so workflow runs and observability data survive API restarts. SQLite uses `data/mastra.db`; PostgreSQL uses `DATABASE_URL` and the `mastra` schema by default. The runtime auto-initializes this store by default for local development. For a managed deployment, initialize it explicitly and then disable runtime schema changes:

```bash
DATABASE_ENGINE=postgres DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run migrate:mastra
DATABASE_ENGINE=postgres DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run verify:mastra
```

Set `MASTRA_STORAGE_AUTO_INIT=false` only after the migration succeeds. `verify:mastra` performs a read-only domain and workflow-run query. Use `MASTRA_DATABASE_URL` or `MASTRA_DATABASE_SCHEMA` when Mastra should use a separate PostgreSQL database or schema.

### Inbound channel adapter

The optional provider-neutral endpoint `POST /api/integrations/inbound` accepts `{ channel, message, conversationId?, customerName?, language?, externalMessageId? }` and routes the message through the normal conversation, retrieval, response, and escalation flow. Configure `CHANNEL_WEBHOOK_SECRET` with a random value of at least 16 characters and send it in `X-ARIA-Channel-Token`. The endpoint is rate-limited and remains disabled when the secret is absent.

### Provider-specific channel adapters

Slack and WhatsApp Cloud API adapters are included for deployments that need direct provider webhooks:

| Provider | Webhook URL | Required secrets | Outbound delivery |
| --- | --- | --- | --- |
| Slack Events API | `/api/integrations/slack/events` | `SLACK_SIGNING_SECRET`, `SLACK_BOT_TOKEN` | Slack `chat.postMessage` |
| WhatsApp Cloud API | `/api/integrations/whatsapp/webhook` | `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN` | Meta Graph API text message |

Slack requests use the provider timestamped signing scheme and ignore bot-generated messages. WhatsApp uses the Meta verification challenge for `GET` and `X-Hub-Signature-256` for `POST`. Both adapters use the provider event/message ID as the durable idempotency key, reuse the standard ARIA conversation workflow, and write audit metadata without message content. Configure the URLs behind HTTPS and keep the provider credentials in the deployment secret manager.

## PostgreSQL migration preparation

The PostgreSQL service is opt-in so the default demo remains SQLite-backed:

```bash
docker compose --profile postgres up -d postgres
DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run migrate:postgres
```

Before running the import, use the non-mutating preflight to validate the connection and SQLite source:

```bash
DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run preflight:postgres
```

The preflight performs a PostgreSQL `SELECT 1`, checks SQLite integrity, and prints source row counts. It does not create, update, or delete PostgreSQL data.

The migration script imports the current SQLite records, embeddings, sessions, conversation metadata, knowledge-document versions, notifications, webhook subscriptions, and Knowledge Graph nodes/relationships inside a transaction. After migration and verification, run the PostgreSQL runtime smoke check before deployment. See `docs/POSTGRES_RUNTIME_CUTOVER.md` for the adapter stages and completion criteria.

After migration, verify the target schema without changing data:

```bash
DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run verify:postgres
```

The verification checks required tables, columns, and production indexes for authentication, conversations, retrieval, notifications, webhooks, and Knowledge Graph storage.
GitHub Actions also provisions PostgreSQL in a dedicated CI job and runs the preflight, migration, and verification commands against a clean database on every push and pull request.

To run the API container against PostgreSQL after migration and verification, add these values to `.env`:

```env
POSTGRES_PASSWORD=use-a-strong-local-or-managed-password
POSTGRES_CONTAINER_DATABASE_URL=postgresql://aria:use-a-strong-local-or-managed-password@postgres:5432/aria
DATABASE_ENGINE=postgres
AUTH_REQUIRED=true
```

Then start the production-shaped Compose profile:

```bash
docker compose --profile postgres-runtime up --build
```

The `aria-api-postgres` service waits for the PostgreSQL health check and reports PostgreSQL through `/api/ready`. Run the migration and verification commands against the host-side PostgreSQL URL before starting this profile. The default `aria-api` service remains SQLite-backed for local demo use.

Production logs can be emitted as structured JSON for a log collector:

```env
LOG_FORMAT=json
LOG_LEVEL=info
```

Each request includes the `X-Request-ID` response header and emits method, route, status, and latency metadata without logging request bodies or provider credentials. The API closes its HTTP listener, database pool, optional Neo4j driver, and SQLite handle during `SIGINT` or `SIGTERM` shutdown.

## PostgreSQL backup and restore

Create and validate a native PostgreSQL custom-format backup:

```bash
DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run backup:postgres
```

Use `POSTGRES_BACKUP_PATH` for a specific filename or `POSTGRES_BACKUP_DIR` for a timestamped backup directory. The command refuses to overwrite an existing file and validates the archive with `pg_restore --list`. Keep generated files in the ignored `backups/` directory and protect them as production data.

Restore is intentionally destructive and requires an explicit confirmation variable. Restore into a maintenance window or a separate verification database, then run `npm run verify:postgres`:

```bash
POSTGRES_RESTORE_CONFIRM=YES DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run restore:postgres -- backups/aria-postgres-20261127T000000Z.dump
DATABASE_URL=postgresql://aria:change-me-before-use@localhost:5432/aria npm run verify:postgres
```

The restore command validates the archive before applying it, uses a single transaction, and does not print database credentials.

## Production checklist

Run the non-mutating hosted deployment preflight before migrating or exposing the API publicly:

```bash
npm run preflight:production
```

The preflight requires PostgreSQL runtime selection, a credentialed `DATABASE_URL`, TLS, protected API routes, explicit CORS origins, an AI provider or remote Mastra endpoint, valid embedded Mastra storage when the embedded server is enabled, a complete Neo4j configuration when selected, and a valid port. It never prints secrets and never changes application data.

For a managed rollout, use this order:

1. Provision the managed PostgreSQL database and store deployment secrets in the host secret manager.
2. Run `npm run preflight:production`, `npm run preflight:postgres`, `npm run migrate:postgres`, `npm run verify:postgres`, and `npm run backup:postgres` against the target database.
3. Deploy the image with `DATABASE_ENGINE=postgres`, `AUTH_REQUIRED=true`, `DB_SSL=true`, and exact `CORS_ORIGINS` values.
4. Route traffic only after `PRODUCTION_API_URL=https://your-api.example.com/api SMOKE_API_TOKEN=... npm run verify:deployment` passes with `database=postgres` and confirms embedded Mastra storage when enabled; then run `VALIDATION_API_URL=https://your-api.example.com/api SMOKE_API_TOKEN=... npm run check:api`.
5. For rollback, stop traffic, redeploy the previous known-good image, verify `/api/ready`, and restore a database backup only after explicitly approving data rollback.

### Manual GitHub production verification

The repository includes a manual, read-only GitHub Actions workflow named `Production verification`. It does not deploy or mutate production data. It runs `verify:deployment` and `check:api` against the supplied API URL using the PostgreSQL expectation and a protected smoke token.

Before using it:

1. Create a GitHub `production` environment for the repository.
2. Add `SMOKE_API_TOKEN` as an environment secret. Use a valid support or admin bearer token with access to the read-only smoke endpoints.
3. Open **Actions > Production verification > Run workflow** and enter the production API base URL ending in `/api`.
4. Treat any failed readiness, PostgreSQL, Mastra storage, correlation-header, or API smoke check as a rollback/triage signal before routing traffic.

The workflow is intentionally manual so a deployment owner can choose the target and approve the verification window. It never prints the smoke token and does not run mutating API calls.

- Set `AUTH_REQUIRED=true`.
- Set `CORS_ORIGINS` to the exact HTTPS production frontend origin(s), without paths or wildcard values. In `NODE_ENV=production`, browser CORS fails closed for every origin not listed.
- Use a strong PostgreSQL password and `DB_SSL=true` for hosted PostgreSQL.
- Configure `GOOGLE_GENERATIVE_AI_API_KEY` or the selected provider key through the deployment secret store.
- Set restrictive CORS origins before public exposure.
- Persist the database volume and configure backups.
- Confirm `/api/health` is monitored and never expose `.env` files.
- Configure deployment monitoring to use `/api/ready` for traffic readiness. It probes the primary database and, when configured, Neo4j; either failure returns HTTP 503. The response reports the primary engine as `database` and the graph engine as `graphStore`.
- Use `SMOKE_API_TOKEN` with `npm run check:api` when `AUTH_REQUIRED=true` so protected read-only endpoints can be checked without performing writes.
- The production container runs as the unprivileged `node` user. Keep the mounted `/app/data` volume writable by that user and do not mount host secrets into the image.
