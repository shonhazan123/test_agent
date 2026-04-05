import { AgentRegistry } from './registry.js'
import { createOpenAiFeedbackAgent } from './openai-feedback-agent.js'
import type { AgentConfig, AnalysisAgent } from '../types/agent.types.js'

export function buildAnalysisAgent(config: AgentConfig): AnalysisAgent {
  const agent = createOpenAiFeedbackAgent(config)
  AgentRegistry.register(agent)
  return agent
}
