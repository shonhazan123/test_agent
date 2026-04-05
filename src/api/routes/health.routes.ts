import type { FastifyInstance } from 'fastify'
import { prisma } from '../../db/prisma.js'
import type { RedisAnalysisCache } from '../../cache/redis-cache.js'
import { loadAgentConfig } from '../../config/loader.js'

export async function registerHealthRoutes(
  app: FastifyInstance,
  redisCache: RedisAnalysisCache,
): Promise<void> {
  app.get('/api/v1/health', async () => {
    let sqlite: 'ok' | 'error' = 'error'
    try {
      await prisma.$queryRaw`SELECT 1`
      sqlite = 'ok'
    } catch {
      sqlite = 'error'
    }

    const redis = await redisCache.ping()
    let agent: 'ok' | 'error' = 'error'
    let models: Record<string, string> | null = null
    try {
      const c = loadAgentConfig()
      agent = c.api_key.length > 0 ? 'ok' : 'error'
      models = { feedback: c.model }
    } catch {
      agent = 'error'
    }

    const redisBad = redis === 'error'
    const degraded = sqlite !== 'ok' || agent !== 'ok' || redisBad
    return {
      status: degraded ? 'degraded' : 'ok',
      sqlite,
      redis,
      agent,
      provider: 'openai',
      models,
    }
  })

  app.get('/api/v1/health/model', async () => ({
    status: 'skipped',
    detail: 'OpenAI provider — no local model warmup',
  }))
}
