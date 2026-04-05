import type { AgentConfig, AgentTrace, ReasoningStepDto } from '../types/agent.types.js'

export function buildReasoningTree(
  config: AgentConfig,
  userPrompt: string,
  rawResponse: string,
  trace: AgentTrace,
): ReasoningStepDto[] {
  const v = trace.validation
  return [
    {
      id: 'step-1',
      label: 'Agent Config',
      node_type: 'planner',
      status: 'ok',
      model: trace.model,
      duration_ms: null,
      tokens: null,
      input_summary: `model=${config.model}, temperature=${config.temperature}, max_tokens=${config.max_tokens}`,
      output_summary: config.system_prompt.trim().slice(0, 2000),
    },
    {
      id: 'step-2',
      label: 'OpenAI API Call',
      node_type: 'tool',
      status: 'ok',
      model: trace.model,
      duration_ms: trace.duration_ms,
      tokens: trace.tokens,
      input_summary: userPrompt.slice(0, 8000),
      output_summary: rawResponse.slice(0, 12000),
    },
    {
      id: 'step-3',
      label: 'Schema Validation',
      node_type: 'responder',
      status: v.ok ? 'ok' : 'error',
      duration_ms: null,
      tokens: null,
      input_summary: v.ok ? 'Zod validation passed' : 'Zod validation failed',
      output_summary: v.ok ? rawResponse.slice(0, 12000) : v.reason,
    },
  ]
}
