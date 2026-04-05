import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'
import type { AgentConfig } from '../types/agent.types.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function substituteEnv(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.replace(/\$\{([^}]+)\}/g, (_, name: string) => {
      const v = process.env[name.trim()]
      return v ?? ''
    })
  }
  if (Array.isArray(value)) return value.map(substituteEnv)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = substituteEnv(v)
    }
    return out
  }
  return value
}

export function loadAgentConfig(): AgentConfig {
  const root = path.resolve(__dirname, '..', '..')
  const configPath = path.join(root, 'config', 'openai.yaml')
  const raw = fs.readFileSync(configPath, 'utf8')
  const doc = substituteEnv(yaml.load(raw)) as Record<string, unknown>
  const openai = doc.openai as Record<string, unknown>
  const feedback = doc.feedback_agent as Record<string, unknown>
  const baseUrl = String(openai?.base_url ?? 'https://api.openai.com/v1')
  const apiKey = String(openai?.api_key ?? process.env.OPENAI_API_KEY ?? '')
  return {
    base_url: baseUrl.replace(/\/$/, ''),
    api_key: apiKey,
    model: String(feedback?.model ?? 'gpt-4o-mini'),
    temperature: Number(feedback?.temperature ?? 0.1),
    max_tokens: Number(feedback?.max_tokens ?? 500),
    system_prompt: String(feedback?.system_prompt ?? ''),
  }
}
