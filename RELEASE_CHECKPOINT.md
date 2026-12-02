# ARIA Release Checkpoint

Date: 2026-12-02
Status: Stable and verified
Branch: `master`
Release tag: `release-2026-12-02`

## Verification

- `npm run lint` passed.
- `npm run build` passed.
- Complete Playwright regression suite passed: 39 tests.
- Agent Workspace, Customer Chat, Knowledge Base, Graph Explorer, Analytics, and Settings were checked at desktop, tablet, small-tablet, and mobile widths.
- No page-level horizontal overflow was detected.
- The Git working tree was clean and synchronized with `origin/master`.

## Run Locally

From PowerShell:

```powershell
cd "D:\My Personal Projects\Major Project\aria-app"
npm install
Copy-Item .env.example .env
npm run dev
```

The development application runs at `http://localhost:5173/` and the API runs at `http://127.0.0.1:8787/`.

## Verification Commands

```powershell
npm run lint
npm run build
npm run test:e2e
npm run validate:final
```

## Secrets And Runtime Files

- Store local keys and provider configuration only in `aria-app/.env`.
- Never commit `aria-app/.env` or copy its values into documentation.
- `.env`, SQLite runtime files, logs, dependencies, build output, and Mastra generated output are ignored by Git.
- Use `aria-app/.env.example` as the safe configuration template.

## Backup

The final source backup is stored outside the repository at:

`D:\My Personal Projects\ARIA Backups\ARIA_release_2026-12-02.zip`

The backup excludes `.git`, `.env`, `node_modules`, `dist`, `.mastra`, test output, logs, and other generated files.
