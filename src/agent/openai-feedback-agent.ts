import OpenAI, { APIConnectionError } from 'openai'
import { zodResponseFormat } from 'openai/helpers/zod'
import { AnalysisResultSchema } from '../types/feedback.types.js'
import type { AnalysisAgent, AgentConfig, AgentTrace } from '../types/agent.types.js'

/** OpenAI SDK hides details behind "Connection error." — surface `cause` for Docker/VPN/proxy issues. */
function describeOpenAINetworkError(err: unknown): string {
  if (err instanceof APIConnectionError) {
    const c = (err as { cause?: unknown }).cause
    const causeText = c instanceof Error ? c.message : c != null ? String(c) : ''
    const hint =
      'If running in Docker: allow outbound HTTPS to api.openai.com; try DNS 8.8.8.8 on the api service; set HTTPS_PROXY if behind a corporate proxy; disable VPN/firewall rules that block containers.'
    return causeText
      ? `OpenAI connection failed (${causeText}). ${hint}`
      : `OpenAI connection failed. ${hint}`
  }
  return err instanceof Error ? err.message : String(err)
}

export function createOpenAiFeedbackAgent(config: AgentConfig): AnalysisAgent {
  const timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS ?? 120_000)

  const client = new OpenAI({
    apiKey: config.api_key,
    baseURL: config.base_url,
    timeout: timeoutMs,
    maxRetries: 2,
  })

  return {
    name: 'openai-feedback',
    async analyze(feedback: string) {
      const started = Date.now()
      let response
      try {
        response = await client.beta.chat.completions.parse({
          model: config.model,
          temperature: config.temperature,
          max_tokens: config.max_tokens,
          messages: [
            { role: 'system', content: config.system_prompt.trim() },
            {
              role: 'user',
              content: `Analyze this feedback:\n\n${feedback}`,
            },
          ],
          response_format: zodResponseFormat(AnalysisResultSchema, 'feedback_analysis'),
        })
      } catch (e) {
        throw new Error(describeOpenAINetworkError(e))
      }

      const duration_ms = Date.now() - started
      const message = response.choices[0]?.message
      const raw = message?.content ?? ''
      const usage = response.usage
      const tokens = {
        cached: usage?.prompt_tokens_details?.cached_tokens ?? null,
        input: usage?.prompt_tokens ?? null,
        output: usage?.completion_tokens ?? null,
      }

      const parsed = message?.parsed
      if (!parsed) {
        const refusal = (message as { refusal?: string } | undefined)?.refusal
        const trace: AgentTrace = {
          agent: 'openai-feedback',
          model: config.model,
          duration_ms,
          tokens,
          validation: {
            ok: false,
            reason: refusal || 'empty parsed output',
          },
        }
        throw Object.assign(new Error(refusal || 'No parsed structured output'), {
          trace,
          raw,
        })
      }

      const trace: AgentTrace = {
        agent: 'openai-feedback',
        model: config.model,
        duration_ms,
        tokens,
        validation: { ok: true },
      }

      return { result: parsed, trace }
    },
  }
}
