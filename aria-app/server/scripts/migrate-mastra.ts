import { createMastraStorage, getMastraStorageMode } from '../../src/mastra/storage.js'

const storage = createMastraStorage({
  ...process.env,
  MASTRA_STORAGE_AUTO_INIT: 'true',
})

try {
  await storage.init()
  console.log(JSON.stringify({ migrated: true, storage: getMastraStorageMode() }))
} finally {
  await storage.close()
}
