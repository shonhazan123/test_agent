import { Redis } from 'ioredis'

export interface CachedAnalysisPayload {
  analysisResult: Record<string, unknown>
  finalAnswer: string
  rawResponse: string
  traceJson: Record<string, unknown>
  observabilityJson: Record<string, unknown>
  latencyMs: number
  totalCachedTokens: number | null
  totalInputTokens: number | null
  totalOutputTokens: number | null
}

export class RedisAnalysisCache {
  private client: Redis | null
  private readonly ttlSeconds: number
  private readonly keyPrefix = 'feedback:analysis:'

  constructor(redisUrl: string | undefined, ttlSeconds: number) {
    this.ttlSeconds = ttlSeconds
    if (!redisUrl) {
      this.client = null
      return
    }
    try {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        retryStrategy: () => null,
      })
      this.client.on('error', () => {
        /* degraded — get/set catch */
      })
    } catch {
      this.client = null
    }
  }

  buildKey(contentHash: string, model: string): string {
    return `${this.keyPrefix}${contentHash}:${model}`
  }

  async get(key: string): Promise<CachedAnalysisPayload | null> {
    if (!this.client) return null
    try {
      const raw = await this.client.get(key)
      if (!raw) return null
      return JSON.parse(raw) as CachedAnalysisPayload
    } catch {
      return null
    }
  }

  async set(key: string, payload: CachedAnalysisPayload): Promise<void> {
    if (!this.client) return
    try {
      await this.client.setex(key, this.ttlSeconds, JSON.stringify(payload))
    } catch {
      /* ignore */
    }
  }

  async ping(): Promise<'ok' | 'error' | 'skipped'> {
    if (!this.client) return 'skipped'
    try {
      const r = await this.client.ping()
      return r === 'PONG' ? 'ok' : 'error'
    } catch {
      return 'error'
    }
  }
}
