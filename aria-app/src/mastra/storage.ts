import { LibSQLStore } from '@mastra/libsql'
import { PostgresStore } from '@mastra/pg'

export type MastraStorageMode = 'sqlite' | 'postgres'
export type MastraStorage = LibSQLStore | PostgresStore

type Environment = NodeJS.ProcessEnv

export function getMastraStorageMode(environment: Environment = process.env): MastraStorageMode {
  return environment.DATABASE_ENGINE?.trim().toLowerCase() === 'postgres' ? 'postgres' : 'sqlite'
}

function shouldAutoInitialize(environment: Environment) {
  return environment.MASTRA_STORAGE_AUTO_INIT?.trim().toLowerCase() !== 'false'
}

export function createMastraStorage(environment: Environment = process.env): MastraStorage {
  const mode = getMastraStorageMode(environment)
  const disableInit = !shouldAutoInitialize(environment)

  if (mode === 'postgres') {
    const connectionString = environment.MASTRA_DATABASE_URL?.trim() || environment.DATABASE_URL?.trim()
    if (!connectionString) {
      throw new Error('DATABASE_URL or MASTRA_DATABASE_URL is required for PostgreSQL Mastra storage')
    }

    return new PostgresStore({
      id: 'aria-mastra-storage',
      connectionString,
      schemaName: environment.MASTRA_DATABASE_SCHEMA?.trim() || 'mastra',
      disableInit,
    })
  }

  return new LibSQLStore({
    id: 'aria-mastra-storage',
    url: environment.MASTRA_SQLITE_URL?.trim() || 'file:./data/mastra.db',
    disableInit,
    connectionTimeoutMs: 5000,
  })
}
