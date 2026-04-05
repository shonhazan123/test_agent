import type { AnalysisResult } from './feedback.types.js'

export interface AgentTrace {
  agent: string
  model: string
  duration_ms: number
  tokens: {
    cached: number | null
    input: number | null
    output: number | null
  }
  validation: { ok: true } | { ok: false; reason: string }
}

export interface AgentConfig {
  model: string
  temperature: number
  max_tokens: number
  system_prompt: string
  base_url: string
  api_key: string
}

export interface AnalysisAgent {
  name: string
  analyze(feedback: string): Promise<{ result: AnalysisResult; trace: AgentTrace }>
}

export interface ReasoningStepDto {
  id: string
  label: string
  node_type: 'planner' | 'tool' | 'responder' | 'error'
  status: 'ok' | 'error'
  model?: string | null
  duration_ms?: number | null
  tokens?: { cached: number | null; input: number | null; output: number | null } | null
  input_summary?: string | null
  output_summary?: string | null
  wave?: number | null
  children?: ReasoningStepDto[]
}
