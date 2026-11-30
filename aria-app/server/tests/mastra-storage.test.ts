import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createMastraStorage, getMastraStorageMode } from '../../src/mastra/storage.js'

test('Mastra storage defaults to a durable local SQLite adapter', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'aria-mastra-'))
  const storage = createMastraStorage({
    DATABASE_ENGINE: 'sqlite',
    MASTRA_SQLITE_URL: `file:${join(directory, 'mastra.db')}`,
  })

  try {
    assert.equal(getMastraStorageMode({ DATABASE_ENGINE: 'sqlite' }), 'sqlite')
    await storage.init()
  } finally {
    await storage.close()
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('Mastra storage selects PostgreSQL without exposing credentials', () => {
  assert.equal(getMastraStorageMode({ DATABASE_ENGINE: 'postgres' }), 'postgres')
  assert.throws(
    () => createMastraStorage({ DATABASE_ENGINE: 'postgres' }),
    /DATABASE_URL or MASTRA_DATABASE_URL is required/,
  )
})
