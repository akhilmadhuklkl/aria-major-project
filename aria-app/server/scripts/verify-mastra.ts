import '../env.js'
import { createMastraStorage, getMastraStorageMode } from '../../src/mastra/storage.js'

const storage = createMastraStorage({
  ...process.env,
  MASTRA_STORAGE_AUTO_INIT: 'false',
})

try {
  const workflows = await storage.getStore('workflows')
  const observability = await storage.getStore('observability')
  if (!workflows || !observability) {
    throw new Error('Mastra workflow and observability storage domains are unavailable')
  }

  const workflowRuns = await workflows.listWorkflowRuns({ perPage: 1 })
  console.log(JSON.stringify({
    verified: true,
    storage: getMastraStorageMode(),
    domains: ['workflows', 'observability'],
    workflowRuns: workflowRuns.total,
  }))
} finally {
  await storage.close()
}
