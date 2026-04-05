import type { AnalysisAgent } from '../types/agent.types.js'

let singleton: AnalysisAgent | null = null

export const AgentRegistry = {
  register(agent: AnalysisAgent): void {
    singleton = agent
  },
  get(): AnalysisAgent {
    if (!singleton) {
      throw new Error('AnalysisAgent not registered — call buildAnalysisAgent first')
    }
    return singleton
  },
}
