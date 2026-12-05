import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectProductionConfig } from '../production-config.js'

const validEnvironment: NodeJS.ProcessEnv = {
  DATABASE_ENGINE: 'postgres',
  DATABASE_URL: 'postgresql://aria:secret@db.example.com:5432/aria',
  DB_SSL: 'true',
  AUTH_REQUIRED: 'true',
  CORS_ORIGINS: 'https://app.example.com',
  GOOGLE_GENERATIVE_AI_API_KEY: 'configured-but-not-printed',
  GRAPH_STORE: 'sqlite',
  PORT: '8787',
}

test('production configuration passes for a hosted PostgreSQL deployment', () => {
  const checks = inspectProductionConfig(validEnvironment)
  assert.equal(checks.every((check) => check.passed), true)
})

test('production configuration rejects unsafe public API settings', () => {
  const checks = inspectProductionConfig({ ...validEnvironment, AUTH_REQUIRED: 'false', DB_SSL: 'false', CORS_ORIGINS: '*' })
  assert.equal(checks.find((check) => check.name === 'Authentication required')?.passed, false)
  assert.equal(checks.find((check) => check.name === 'PostgreSQL TLS enabled')?.passed, false)
  assert.equal(checks.find((check) => check.name === 'Explicit CORS origins configured')?.passed, false)
})

test('production configuration requires secure origin-only CORS values', () => {
  const insecure = inspectProductionConfig({ ...validEnvironment, CORS_ORIGINS: 'http://app.example.com' })
  assert.equal(insecure.find((check) => check.name === 'Explicit CORS origins configured')?.passed, false)

  const pathBased = inspectProductionConfig({ ...validEnvironment, CORS_ORIGINS: 'https://app.example.com/support' })
  assert.equal(pathBased.find((check) => check.name === 'Explicit CORS origins configured')?.passed, false)

  const secure = inspectProductionConfig({ ...validEnvironment, CORS_ORIGINS: 'https://app.example.com,https://admin.example.com' })
  assert.equal(secure.find((check) => check.name === 'Explicit CORS origins configured')?.passed, true)
})

test('production configuration validates inbound channel authentication mode', () => {
  const signatureOnly = inspectProductionConfig({ ...validEnvironment, CHANNEL_WEBHOOK_AUTH_MODE: 'signature' })
  assert.equal(signatureOnly.find((check) => check.name === 'Inbound channel authentication mode')?.passed, true)

  const invalid = inspectProductionConfig({ ...validEnvironment, CHANNEL_WEBHOOK_AUTH_MODE: 'shared-secret-only' })
  assert.equal(invalid.find((check) => check.name === 'Inbound channel authentication mode')?.passed, false)
})

test('production configuration accepts a remote Mastra provider without a local model key', () => {
  const checks = inspectProductionConfig({ ...validEnvironment, GOOGLE_GENERATIVE_AI_API_KEY: '', MASTRA_AGENT_URL: 'https://mastra.example.com/api/agents/aria/generate' })
  assert.equal(checks.find((check) => check.name === 'AI provider configured')?.passed, true)
})

test('production configuration requires complete Neo4j settings when selected', () => {
  const checks = inspectProductionConfig({ ...validEnvironment, GRAPH_STORE: 'neo4j', NEO4J_URI: 'neo4j+s://graph.example.com', NEO4J_USER: 'neo4j' })
  assert.equal(checks.find((check) => check.name === 'Knowledge graph configuration')?.passed, false)
})

test('production configuration validates embedded Mastra storage', () => {
  const checks = inspectProductionConfig({ ...validEnvironment, ENABLE_MASTRA_SERVER: 'true' })
  assert.equal(checks.find((check) => check.name === 'Mastra storage configuration')?.passed, true)

  const missingUrl = inspectProductionConfig({ ...validEnvironment, ENABLE_MASTRA_SERVER: 'true', DATABASE_URL: '' })
  assert.equal(missingUrl.find((check) => check.name === 'Mastra storage configuration')?.passed, false)
})

test('production configuration accepts a separate Mastra database and rejects unsafe options', () => {
  const separateDatabase = inspectProductionConfig({
    ...validEnvironment,
    ENABLE_MASTRA_SERVER: 'true',
    MASTRA_DATABASE_URL: 'postgresql://mastra:secret@mastra.example.com:5432/mastra',
    MASTRA_DATABASE_SCHEMA: 'aria_mastra',
  })
  assert.equal(separateDatabase.find((check) => check.name === 'Mastra storage configuration')?.passed, true)

  const unsafe = inspectProductionConfig({
    ...validEnvironment,
    ENABLE_MASTRA_SERVER: 'true',
    MASTRA_DATABASE_SCHEMA: 'aria-mastra',
    MASTRA_STORAGE_AUTO_INIT: 'sometimes',
  })
  assert.equal(unsafe.find((check) => check.name === 'Mastra storage configuration')?.passed, false)
})
