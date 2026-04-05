import { createHash } from 'node:crypto'
import type { Feedback } from '@prisma/client'
import { Prisma } from '@prisma/client'
import { buildAnalysisAgent } from '../agent/factory.js'
import { loadAgentConfig } from '../config/loader.js'
import type { RedisAnalysisCache, CachedAnalysisPayload } from '../cache/redis-cache.js'
import { FeedbackRepository } from '../db/feedback.repository.js'
import type { AnalysisQueue } from '../queue/analysis-queue.js'
import { AnalysisResultSchema, formatFinalAnswer } from '../types/feedback.types.js'
import type { AgentTrace } from '../types/agent.types.js'
import { buildReasoningTree } from './reasoning-tree.js'

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function buildObservability(
  traceJson: Record<string, unknown>,
  tokens: { cached: number | null; input: number | null; output: number | null },
): Record<string, unknown> {
  return {
    version: 1,
    feedback_agent: true,
    trace: traceJson,
    totals: {
      total_cached_tokens: tokens.cached,
      total_input_tokens: tokens.input,
      total_output_tokens: tokens.output,
    },
  }
}

export class FeedbackService {
  private readonly repo: FeedbackRepository
  private readonly cache: RedisAnalysisCache
  private readonly queue: AnalysisQueue

  constructor(deps: {
    repository: FeedbackRepository
    cache: RedisAnalysisCache
    queue: AnalysisQueue
  }) {
    this.repo = deps.repository
    this.cache = deps.cache
    this.queue = deps.queue
  }

  private async waitForTerminalState(
    id: string,
    opts: { timeoutMs: number; intervalMs: number },
  ): Promise<Feedback> {
    const deadline = Date.now() + opts.timeoutMs
    for (;;) {
      const row = await this.repo.getById(id)
      if (!row) throw new Error('Feedback not found')
      if (row.status === 'DONE' || row.status === 'FAILED') return row
      if (Date.now() > deadline) {
        throw new Error('Timed out waiting for analysis')
      }
      await new Promise((r) => setTimeout(r, opts.intervalMs))
    }
  }

  async createAndRunTask(taskText: string): Promise<{
    task_id: string
    final_answer: string
    latency_ms: number | null
    total_cached_tokens: number | null
    total_input_tokens: number | null
    total_output_tokens: number | null
  }> {
    const normalized = taskText.trim()
    const contentHash = sha256Hex(normalized)
    const requestStarted = Date.now()
    const config = loadAgentConfig()
    const agent = buildAnalysisAgent(config)
    const cacheKey = this.cache.buildKey(contentHash, config.model)

    const cached = await this.cache.get(cacheKey)
    if (cached) {
      const row = await this.findOrCreateByHash(normalized, contentHash)
      if (row.status !== 'DONE') {
        await this.applyCachePayload(row.id, cached)
      }
      const updated = await this.repo.getById(row.id)
      return this.toSubmitResponse(
        updated!,
        cached.finalAnswer,
        Date.now() - requestStarted,
      )
    }

    let row = await this.repo.findByContentHash(contentHash)
    if (!row) {
      try {
        row = await this.repo.createReceived(normalized, contentHash)
      } catch (e: unknown) {
        if ((e as { code?: string }).code === 'P2002') {
          row = await this.repo.findByContentHash(contentHash)
        }
        if (!row) throw e
      }
    }

    if (row.status === 'DONE') {
      return this.toSubmitResponse(row, undefined, Date.now() - requestStarted)
    }

    if (row.status === 'FAILED') {
      await this.repo.resetFailedToReceived(row.id)
    }

    row = (await this.repo.getById(row.id))!
    if (!row) throw new Error('Feedback row missing after create')

    await this.queue.enqueue(async () => {
      await this.runAnalysisJob(row.id, normalized, config, agent, cacheKey)
    })

    const done = await this.waitForTerminalState(row.id, { timeoutMs: 120_000, intervalMs: 150 })
    return this.toSubmitResponse(done, undefined, Date.now() - requestStarted)
  }

  private async findOrCreateByHash(normalized: string, contentHash: string): Promise<Feedback> {
    const existing = await this.repo.findByContentHash(contentHash)
    if (existing) return existing
    try {
      return await this.repo.createReceived(normalized, contentHash)
    } catch (e: unknown) {
      if ((e as { code?: string }).code === 'P2002') {
        const again = await this.repo.findByContentHash(contentHash)
        if (again) return again
      }
      throw e
    }
  }

  private async applyCachePayload(id: string, cached: CachedAnalysisPayload): Promise<void> {
    const analysis = AnalysisResultSchema.parse(cached.analysisResult)
    await this.repo.markDone(id, {
      rawResponse: cached.rawResponse,
      analysisResult: analysis as unknown as Prisma.InputJsonValue,
      traceJson: cached.traceJson as unknown as Prisma.InputJsonValue,
      observabilityJson: cached.observabilityJson as unknown as Prisma.InputJsonValue,
      latencyMs: cached.latencyMs,
      totalCachedTokens: cached.totalCachedTokens,
      totalInputTokens: cached.totalInputTokens,
      totalOutputTokens: cached.totalOutputTokens,
    })
  }

  private async runAnalysisJob(
    id: string,
    normalized: string,
    config: ReturnType<typeof loadAgentConfig>,
    agent: ReturnType<typeof buildAnalysisAgent>,
    cacheKey: string,
  ): Promise<void> {
    const claimed = await this.repo.tryClaimForAnalyzing(id)
    if (!claimed) return

    const userPrompt = `Analyze this feedback:\n\n${normalized}`
    let rawResponse = ''
    try {
      const { result, trace } = await agent.analyze(normalized)
      rawResponse = JSON.stringify(result)
      AnalysisResultSchema.parse(result)

      const reasoningTree = buildReasoningTree(config, userPrompt, rawResponse, trace)
      const traceJson = {
        agent_trace: trace,
        reasoning_tree: reasoningTree,
      }
      const observabilityJson = buildObservability(traceJson, trace.tokens)
      const finalAnswer = formatFinalAnswer(result)

      await this.repo.markDone(id, {
        rawResponse,
        analysisResult: result as unknown as Prisma.InputJsonValue,
        traceJson: traceJson as unknown as Prisma.InputJsonValue,
        observabilityJson: observabilityJson as unknown as Prisma.InputJsonValue,
        latencyMs: trace.duration_ms,
        totalCachedTokens: trace.tokens.cached,
        totalInputTokens: trace.tokens.input,
        totalOutputTokens: trace.tokens.output,
      })

      await this.cache.set(cacheKey, {
        analysisResult: result as unknown as Record<string, unknown>,
        finalAnswer,
        rawResponse,
        traceJson: traceJson as unknown as Record<string, unknown>,
        observabilityJson: observabilityJson as Record<string, unknown>,
        latencyMs: trace.duration_ms,
        totalCachedTokens: trace.tokens.cached,
        totalInputTokens: trace.tokens.input,
        totalOutputTokens: trace.tokens.output,
      })
    } catch (e: unknown) {
      const err = e as { trace?: AgentTrace; raw?: string; message?: string }
      rawResponse = typeof err.raw === 'string' ? err.raw : rawResponse
      const trace = err.trace
      let traceJson: Record<string, unknown> | null = null
      let observabilityJson: Record<string, unknown> | null = null
      if (trace) {
        const reasoningTree = buildReasoningTree(config, userPrompt, rawResponse || '', trace)
        traceJson = { agent_trace: trace, reasoning_tree: reasoningTree }
        observabilityJson = buildObservability(traceJson, trace.tokens)
      }
      await this.repo.markFailed(id, {
        rawResponse: rawResponse || null,
        errorMessage: err.message ?? String(e),
        traceJson: traceJson as Prisma.InputJsonValue | null,
        observabilityJson: observabilityJson as Prisma.InputJsonValue | null,
      })
    }
  }

  private toSubmitResponse(
    row: Feedback,
    finalAnswerOverride: string | undefined,
    latency_ms: number,
  ) {
    let final_answer = finalAnswerOverride ?? ''
    if (!final_answer && row.analysisResult) {
      const parsed = AnalysisResultSchema.safeParse(row.analysisResult)
      if (parsed.success) final_answer = formatFinalAnswer(parsed.data)
    }
    if (row.status === 'FAILED') {
      final_answer = row.errorMessage
        ? `Analysis failed: ${row.errorMessage}`
        : 'Analysis failed.'
    }
    return {
      task_id: row.id,
      final_answer,
      latency_ms: row.latencyMs ?? latency_ms,
      total_cached_tokens: row.totalCachedTokens,
      total_input_tokens: row.totalInputTokens,
      total_output_tokens: row.totalOutputTokens,
    }
  }

  async getTask(id: string): Promise<Feedback | null> {
    return this.repo.getById(id)
  }

  toDetailResponse(row: Feedback) {
    const obs = (row.observabilityJson as Record<string, unknown> | null) ?? {}
    return {
      task_id: row.id,
      final_answer: this.finalAnswerFromRow(row),
      latency_ms: row.latencyMs,
      total_cached_tokens: row.totalCachedTokens,
      total_input_tokens: row.totalInputTokens,
      total_output_tokens: row.totalOutputTokens,
      observability: obs,
    }
  }

  toDebugResponse(row: Feedback) {
    const traceJson = (row.traceJson as { reasoning_tree?: unknown } | null) ?? {}
    const tree = Array.isArray(traceJson.reasoning_tree) ? traceJson.reasoning_tree : []
    return {
      task_id: row.id,
      task_text: row.content,
      status: row.status,
      final_answer: this.finalAnswerFromRow(row),
      error_message: row.errorMessage,
      created_at: row.createdAt.toISOString(),
      completed_at: row.completedAt?.toISOString() ?? null,
      latency_ms: row.latencyMs,
      total_cached_tokens: row.totalCachedTokens,
      total_input_tokens: row.totalInputTokens,
      total_output_tokens: row.totalOutputTokens,
      reasoning_tree: tree,
    }
  }

  private finalAnswerFromRow(row: Feedback): string {
    if (row.status === 'FAILED') {
      return row.errorMessage ? `Analysis failed: ${row.errorMessage}` : 'Analysis failed.'
    }
    if (!row.analysisResult) return ''
    const parsed = AnalysisResultSchema.safeParse(row.analysisResult)
    return parsed.success ? formatFinalAnswer(parsed.data) : ''
  }

  async listFeedback() {
    const rows = await this.repo.listAll()
    return rows.map((r) => ({
      id: r.id,
      content: r.content,
      status: r.status,
      analysis: r.analysisResult,
      error_message: r.errorMessage,
      created_at: r.createdAt.toISOString(),
      updated_at: r.updatedAt.toISOString(),
    }))
  }

  async retry(id: string): Promise<boolean> {
    const reset = await this.repo.resetFailedToReceived(id)
    if (!reset) return false
    const config = loadAgentConfig()
    const agent = buildAnalysisAgent(config)
    const cacheKey = this.cache.buildKey(reset.contentHash, config.model)
    void this.queue.enqueue(async () => {
      await this.runAnalysisJob(reset.id, reset.content.trim(), config, agent, cacheKey)
    })
    return true
  }
}
