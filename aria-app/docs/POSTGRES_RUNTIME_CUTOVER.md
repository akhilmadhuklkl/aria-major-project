# PostgreSQL Runtime Cutover

## Current State

ARIA defaults to SQLite through Node's synchronous `DatabaseSync` API. The live request handlers depend on the runtime repository factory, and an explicit `DATABASE_ENGINE=postgres` selection now uses the PostgreSQL repository set after migration and schema verification.

SQLite remains the safe local/demo default. PostgreSQL runtime selection requires `DATABASE_URL`, a completed migration, and a successful readiness/API smoke check; the server fails fast for any other engine value.

## Adapter Progress

SQLite storage boundaries now cover authentication, conversations/messages, feedback, notifications, audit logs, webhooks, knowledge/embeddings, analytics, system probes, and graph operations.

The asynchronous PostgreSQL notification repository supports the notification lifecycle used by the live runtime when `DATABASE_ENGINE=postgres`. Its unit tests run with `npm test`; its real PostgreSQL lifecycle test runs with `npm run test:postgres` when `DATABASE_URL` is set. GitHub Actions runs that integration test in the PostgreSQL job after schema verification. Tests use a connection-local temporary notification table and roll back, leaving imported notification records unchanged.

The asynchronous PostgreSQL feedback repository now supports customer ratings and agent feedback writes, with parameterized values and nullable fields. Unit tests run with `npm test`; `npm run test:postgres` also covers real PostgreSQL round-trips, duplicate IDs, and foreign-key failures using temporary tables and rollback. PostgreSQL-mode feedback routes use this adapter.

The asynchronous PostgreSQL audit repository supports event insertion and recent-event listing, with JSONB metadata, numeric ID mapping, ISO timestamps, and existing default actor values. Its integration test uses temporary tables with a test-local identity sequence and checks metadata round-trips and actor deletion. PostgreSQL-mode audit routes and audit side effects use this adapter.

Shared cross-engine contract coverage now runs against the knowledge, graph, conversation, feedback, notification, audit, authentication, analytics, system, and webhook repositories in both SQLite and PostgreSQL test paths. Repository contract coverage is complete. Password changes now update credentials and revoke existing sessions atomically in both adapters. The remaining work is hosted deployment configuration and operational rollout, not adapter implementation.

The asynchronous PostgreSQL authentication repository now provides user and session persistence, case-insensitive email lookup, public user projections, credential updates, and session revocation. Schema setup remains migration-owned; the adapter checks the migrated tables rather than creating them on a login request. A unique index on `lower(email)` preserves SQLite's email uniqueness behavior. Shared contract tests now verify the equivalent SQLite and PostgreSQL lifecycle, including role filtering and credential redaction. Password hashing, expiry enforcement, and authorization remain service responsibilities; credential updates and session revocation are persisted through one atomic repository operation. PostgreSQL-mode authentication routes use this adapter.

The asynchronous PostgreSQL conversation repository now covers conversation/message writes and reads, case-insensitive search, pagination, global queue counts, partial metadata updates, latest-assistant lookup, and customer context. JSON array fields are explicitly serialized for JSONB parameters. Metadata updates are a single SQL statement that preserves omitted fields while allowing explicit unassignment and clearing tags/escalation. Real-database tests use temporary tables and rollback. PostgreSQL-mode chat and Agent Workspace routes use this adapter.

The PostgreSQL knowledge repository covers document lifecycle, version history, embeddings, usage counts, and feedback attribution. Document creation and updates use transactions so version history stays in sync with content and stale embeddings are invalidated atomically. Upload indexing now persists the document, initial version, and embedding in one transaction after embedding generation succeeds. Archived documents remain excluded from indexing and semantic retrieval. The adapter is exercised by `npm run test:postgres` and is used by PostgreSQL-mode knowledge and retrieval routes.

The asynchronous PostgreSQL webhook repository now covers subscription creation, activation changes, deletion, delivery logging, and bounded delivery history. Event lists are serialized as JSONB parameters, delivery history never exposes subscription secrets, and foreign-key cascade behavior is tested against PostgreSQL. Shared contract tests now verify the equivalent SQLite and PostgreSQL lifecycle, including secret-safe delivery projections and limit behavior. PostgreSQL-mode webhook routes use this adapter.

The asynchronous PostgreSQL analytics repository now mirrors the SQLite metrics contract for date-filtered counts, feedback quality, retrieval methods, model providers, confidence thresholds, escalation, grounding, latency, and daily quality trends. Aggregate values are normalized from PostgreSQL numeric results, and JSONB source presence is evaluated without relying on SQLite text comparisons. Shared contract tests verify empty aggregates, date cutoffs, grouping, numeric normalization, and confidence-threshold behavior. PostgreSQL-mode analytics routes use this adapter.

The asynchronous PostgreSQL system repository now supports connectivity probes and conversation/feedback record counts for readiness and operational status checks. PostgreSQL count results are normalized to application numbers, and a shared contract verifies empty and populated count behavior in both database paths. PostgreSQL-mode readiness and system-status routes use this adapter.

The asynchronous PostgreSQL graph repository now supports typed node upserts, JSONB properties, directed relationship upserts, bounded path queries, one-hop knowledge-title lookup, and foreign-key cascade deletion. Its behavior is covered against real PostgreSQL temporary tables and is exposed through the runtime factory.

The runtime repository factory assembles all asynchronous PostgreSQL adapters behind one explicit `createRuntimeRepositories('postgres', ...)` boundary and owns pool shutdown. The CI pipeline starts the API against the migrated PostgreSQL database and runs readiness plus read-only API smoke checks before a PostgreSQL runtime change can pass verification.

The first controlled runtime integration now routes `/api/ready` and `/api/system-status` through the factory's async system repository. The SQLite implementation is wrapped without changing its behavior, while the PostgreSQL implementation is selected automatically by the same dependency boundary when PostgreSQL runtime support is enabled.

Authentication is now the first feature boundary using the same runtime selection. Bootstrap, login, session validation, logout, password changes, user listings, and support-agent listings use the async auth service; SQLite remains the default while PostgreSQL is an explicit opt-in.

Conversation persistence is now the second feature boundary. Chat message writes, conversation listing and paging, metadata updates, customer context, exports, message history, and agent-action lookups use the runtime-selected async conversation repository while preserving the existing API response shapes.

Feedback persistence is now the third feature boundary. Customer ratings and agent accept, edit, and reject actions use the runtime-selected async feedback repository; existing notification, webhook, and audit side effects remain part of the route workflow.

Notifications and audit logging are now the fourth feature boundary. Notification listing, read-state updates, creation, audit listing, and audit writes use the runtime-selected async repositories, including side effects from knowledge, conversation, feedback, graph, webhook, and authentication routes.

Knowledge persistence and retrieval are now the fifth feature boundary. Knowledge CRUD, archive and restore, version history, embedding reads and writes, usage counters, source-feedback statistics, chat keyword search, semantic retrieval, feedback adaptation, and the indexing/evaluation scripts use the runtime-selected knowledge repository.

Webhook persistence and delivery history are now the sixth feature boundary. Subscription creation, listing, activation, deletion, delivery records, event filtering, retries, and test deliveries use the runtime-selected async webhook repository while preserving HMAC signing and the public secret-safe response shape.

Analytics is now the seventh feature boundary. The summary endpoint reads conversation, feedback, retrieval, provider, confidence, latency, escalation, and quality-trend metrics through the runtime-selected analytics repository.

Knowledge graph persistence is now the eighth feature boundary. Graph node and relationship CRUD, bounded path queries, and graph-assisted knowledge-title lookup use the runtime-selected graph repository; the optional Neo4j path remains available when `GRAPH_STORE=neo4j` is configured. All eight request-handler boundaries now use the factory. PostgreSQL selection is explicit and verified. Non-mutating hosted deployment preflight and verification commands now reject missing TLS, authentication, explicit CORS, database, graph, AI-provider, readiness, or correlation-header checks before traffic is routed. The embedded Mastra agent can now serve the main chat flow when enabled, with local fallback on provider failure. The remaining operational step is executing the managed deployment and monitoring its rollout.

## Cutover Stages

1. Complete: define repository interfaces for authentication, conversations, messages, knowledge, feedback, notifications, webhooks, graph data, and audit logs.
2. Complete: implement PostgreSQL repositories using the existing `pg` pool configuration and parameterized queries.
3. Complete: convert request handlers and retrieval services to depend on repository interfaces instead of importing the SQLite singleton.
4. Complete: add transaction boundaries for chat persistence, knowledge lifecycle updates, webhook records, and audit events.
5. Complete: run SQLite and PostgreSQL contract tests against the same fixtures.
6. Complete: add explicit `DATABASE_ENGINE` selection; SQLite remains the default and invalid values fail fast.
7. Complete in CI: run migration, schema/index and row-count verification, backup/restore rehearsal, readiness checks, and read-only API smoke checks against PostgreSQL.
8. Complete: add `npm run preflight:production`, `npm run verify:deployment`, and document the hosted migration, backup, readiness, monitoring, and rollback sequence.
9. Remaining for hosted rollout: configure managed PostgreSQL secrets, run the final production migration and backup, deploy the PostgreSQL runtime profile or equivalent service, monitor `/api/ready`, and assign rollback ownership.

## Completion Criteria

- No production request handler imports the SQLite singleton directly.
- PostgreSQL and SQLite pass the same backend contract tests.
- `/api/health` and `/api/ready` report the selected runtime engine.
- Migration verification confirms schema, indexes, completion marker, and source/target row counts.
- Backup and restore procedures are documented and the backup archive is validated in CI.
- The `postgres-runtime` Compose profile requires an explicit PostgreSQL password and container database URL, waits for PostgreSQL health, and exposes a readiness health check for the API container.
- The default SQLite demo path remains available for local development.

The current migration, backup, restore, preflight, and Compose runtime commands are documented in `DEPLOYMENT.md`. This document records the completed cross-engine runtime work and the remaining hosted deployment execution.

The repository also includes a manual `Production verification` GitHub Actions workflow. Once a hosted service is deployed, it runs the existing read-only deployment verification and API smoke scripts against a supplied `/api` URL using a protected `SMOKE_API_TOKEN`; it does not perform the deployment itself.
