# ARIA

Adaptive Response Intelligence Assistant for customer support optimization.

ARIA is a React, Express, SQLite, Mastra-ready support assistant prototype. It demonstrates how a customer support system can generate grounded responses, store feedback, adapt source ranking, and show operational analytics.

## Current Features

- React TypeScript frontend with fixed dashboard shell.
- Agent Workspace for reviewing, editing, accepting, regenerating, and rejecting AI suggestions.
- Customer Chat connected to the backend API.
- Knowledge Base for indexed support policies, FAQs, and procedures.
- Knowledge document upload and automatic indexing for PDF, DOCX, TXT, and CSV files.
- Analytics dashboard with response quality, learning signals, source quality, and topic metrics.
- Help and Settings modals for demo guidance and system status.
- Single light-mode dashboard interface for a consistent final demo experience.
- Express backend API.
- SQLite persistence for conversations, messages, feedback, agent actions, knowledge records, and embeddings.
- Semantic retrieval using local MiniLM embeddings through Transformers.js.
- Feedback adaptation ranker with bounded source-quality adjustment.
- Mastra-compatible AI endpoint support with local fallback behavior.
- Gemini provider configuration support for final live LLM generation.

## Prerequisites

- Node.js 22 or newer is recommended because this project uses Node's built-in SQLite support.
- npm
- Optional: Google Gemini API key from Google AI Studio

## Environment Setup

Create a local `.env` file from the safe template:

```bash
copy .env.example .env
```

Minimum local setup:

```env
PORT=8787
```

Optional Gemini and Mastra setup:

```env
ENABLE_MASTRA_SERVER=true
MASTRA_MODEL=google/gemini-2.5-flash
GOOGLE_GENERATIVE_AI_API_KEY=
MASTRA_AGENT_URL=http://localhost:8787/api/agents/aria-support-agent/generate
```

Never commit `.env` or real API keys.

## Run Locally

Install dependencies:

```bash
npm install
```

Start frontend and backend together:

```bash
npm run dev
```

Frontend:

```text
http://localhost:5173
```

Backend:

```text
http://localhost:8787/api
```

Health check:

```text
http://localhost:8787/api/health
```

## Useful Scripts

```bash
npm run dev
npm run dev:client
npm run dev:server
npm run start:server
npm run index:knowledge
npm run evaluate:retrieval
npm run evaluate:adaptation
npm run validate:final
npm run lint
npm run build
npm run preview
```

## Documentation

- [`API_REFERENCE.md`](./API_REFERENCE.md): backend endpoint documentation, request/response examples, validation behavior, and demo API checks.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md): full-stack architecture, AI integration, persistence, and module layout.
- [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md): SQLite schema, entity relationships, data flow, retrieval storage, and feedback-learning persistence.
- [`FRONTEND_ARCHITECTURE.md`](./FRONTEND_ARCHITECTURE.md): frontend layout, screens, components, state flow, and UX structure.
- [`SYSTEM_WORKFLOWS.md`](./SYSTEM_WORKFLOWS.md): end-to-end workflows for chat, agent actions, knowledge, retrieval, feedback learning, analytics, Mastra fallback, and final demo.

## Final Validation

With the backend running locally, execute:

```bash
npm run validate:final
```

The final validation checks:

- backend health
- SQLite database status
- semantic retrieval metadata
- knowledge records
- grounded chat response
- source evidence
- customer feedback storage
- agent action storage
- unrelated-query escalation
- analytics learning summary

To validate a different backend URL:

```bash
set VALIDATION_API_URL=http://localhost:8787/api
npm run validate:final
```

## Semantic Retrieval

ARIA uses Transformers.js with `Xenova/all-MiniLM-L6-v2` to generate local sentence embeddings. Indexed knowledge records are stored as normalized 384-dimensional vectors in SQLite.

Index or refresh knowledge embeddings:

```bash
npm run index:knowledge
```

Evaluate semantic retrieval:

```bash
npm run evaluate:retrieval
```

The evaluator tests paraphrased support questions and unrelated questions. Semantic retrieval is the primary retrieval method. Keyword retrieval remains as a fallback if the embedding runtime is unavailable.

## Knowledge Document Upload

The Knowledge Base supports document upload from the UI and the `POST /api/knowledge/upload` endpoint.

- Supported formats: PDF, DOCX, TXT, and CSV.
- Maximum upload size: 10 MB.
- Text is extracted in memory, normalized, and embedded with the local MiniLM model.
- The document and its embedding are stored together, so a successful upload is immediately eligible for semantic retrieval.
- The original filename is retained for traceability, version history, notifications, and audit records.
- Empty or unreadable documents are rejected before they enter the knowledge base.

The upload path is:

```text
Choose file -> validate format and size -> extract text -> generate embedding
           -> persist document + embedding -> show Indexed status -> use in retrieval
```

## Feedback Adaptation

ARIA combines semantic similarity with a bounded feedback adjustment:

```text
adjusted score = semantic similarity + feedback adjustment
```

Feedback adjustment is capped at `+/- 0.03`, so customer ratings and agent actions can reorder close matches without overriding clearly relevant knowledge.

Evaluate adaptation safety:

```bash
npm run evaluate:adaptation
```

## Mastra Integration

The frontend always calls ARIA's backend API. This means the UI does not need to change when switching between local fallback generation, local Mastra, or a future Mastra Cloud endpoint.

Embedded Mastra server mode (also routes the main `/api/chat` flow through the registered agent):

```env
ENABLE_MASTRA_SERVER=true
MASTRA_MODEL=google/gemini-2.5-flash
GOOGLE_GENERATIVE_AI_API_KEY=
MASTRA_STORAGE_AUTO_INIT=true
```

Mastra-compatible endpoint:

```text
POST http://localhost:8787/api/agents/aria-support-agent/generate
```

Connect chat generation to a Mastra endpoint:

```env
MASTRA_AGENT_URL=http://localhost:8787/api/agents/aria-support-agent/generate
```

If the embedded Mastra call or Gemini is unavailable, ARIA keeps the demo stable through the local knowledge fallback.

When embedded Mastra is enabled, ARIA stores Mastra workflow and observability state durably. SQLite uses `data/mastra.db`; PostgreSQL uses the configured `DATABASE_URL` in the `mastra` schema by default. For a deployment that manages schema changes separately, run `npm run migrate:mastra` with the target environment and then set `MASTRA_STORAGE_AUTO_INIT=false` for the runtime.

Optional external channels can submit messages through the authenticated provider-neutral endpoint `POST /api/integrations/inbound` after setting `CHANNEL_WEBHOOK_SECRET`. Include a provider message ID as `externalMessageId` to make webhook retries idempotent; repeated deliveries return the original response instead of duplicating the conversation exchange. Signed requests can be enforced with `CHANNEL_WEBHOOK_AUTH_MODE=signature`; the default `either` mode supports token and HMAC authentication during connector migration. Accepted, duplicate, and invalid deliveries are auditable without logging customer message content. The adapter returns the ARIA conversation ID and generated response, allowing a future Slack, WhatsApp, Teams, or email connector to reuse the same backend workflow without duplicating retrieval or persistence logic.

Provider-specific adapters are available for Slack and WhatsApp Cloud API:

- Slack Events API: `POST /api/integrations/slack/events`. Configure `SLACK_SIGNING_SECRET` and `SLACK_BOT_TOKEN`. URL verification, replay-resistant request signatures, bot-message filtering, idempotent event handling, outbound `chat.postMessage`, and audit events are supported.
- WhatsApp Cloud API: `GET` and `POST /api/integrations/whatsapp/webhook`. Configure `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, and `WHATSAPP_ACCESS_TOKEN`. Meta webhook verification, HMAC validation, text-message parsing, idempotent message handling, Graph API replies, and audit events are supported.

Both adapters reuse the same ARIA retrieval, response generation, conversation persistence, escalation, and feedback workflow as the web chat. They do not log message content or provider credentials. Provider secrets should be configured only in the deployment secret manager.

## Production Build

Create a production build:

```bash
npm run build
```

Preview the built frontend:

```bash
npm run preview
```

The backend must still be running separately for API-backed workflows.

For a PostgreSQL-backed container deployment, complete the migration and verification steps in [`DEPLOYMENT.md`](./DEPLOYMENT.md), set `POSTGRES_CONTAINER_DATABASE_URL` to use the Compose service host `postgres`, and start:

```bash
docker compose --profile postgres-runtime up --build
```

The regular `aria-api` service remains the SQLite-backed local/demo path.

## Git Safety

The following must stay uncommitted:

- `.env`
- API keys
- `node_modules/`
- `dist/`
- SQLite database files under `data/`
- `.cache/`
- logs

Use `.env.example` for documentation and `.env` for local secrets.
