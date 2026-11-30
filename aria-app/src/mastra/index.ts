import { Mastra } from '@mastra/core'
import { ariaSupportAgent } from './agents/aria-support-agent.js'
import { createMastraStorage } from './storage.js'
import { supportResponseWorkflow } from './workflows/support-response-workflow.js'

export const mastra = new Mastra({
  storage: createMastraStorage(),
  agents: {
    ariaSupportAgent,
  },
  workflows: {
    supportResponseWorkflow,
  },
})
