import Fastify from 'fastify'
import cors from '@fastify/cors'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { registerErrorHandler } from './middleware/error-handler.js'
import { RedisAnalysisCache } from './cache/redis-cache.js'
import { FeedbackRepository } from './db/feedback.repository.js'
import { AnalysisQueue } from './queue/analysis-queue.js'
import { FeedbackService } from './services/feedback.service.js'
import { registerHealthRoutes } from './api/routes/health.routes.js'
import { registerFeedbackRoutes } from './api/routes/feedback.routes.js'
import { registerFeedbackListRoutes } from './api/routes/feedback-list.routes.js'

function parseCorsOrigins(): string[] | boolean {
  const raw = process.env.CORS_ORIGINS
  if (!raw || raw === '*') return true
  return raw.split(',').map((s) => s.trim()).filter(Boolean)
}

function optionalApiKeyPreHandler(apiKey: string | undefined) {
  if (!apiKey) return undefined
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const path = request.url.split('?')[0] ?? request.url
    if (path.startsWith('/api/v1/health')) return
    const h = request.headers['x-api-key']
    if (h !== apiKey) {
      return reply.status(401).send({ error: { message: 'Unauthorized' } })
    }
  }
}

export async function buildApp() {
  const app = Fastify({ logger: true })
  registerErrorHandler(app)

  await app.register(cors, { origin: parseCorsOrigins() })

  const ttl = Number(process.env.CACHE_TTL_SECONDS ?? 3600)
  const redisUrl =
    process.env.REDIS_OPTIONAL === 'true' && !process.env.REDIS_URL
      ? undefined
      : process.env.REDIS_URL
  const redisCache = new RedisAnalysisCache(redisUrl, ttl)

  const repository = new FeedbackRepository()
  const queue = new AnalysisQueue()
  const feedbackService = new FeedbackService({
    repository,
    cache: redisCache,
    queue,
  })

  const apiKey = process.env.API_KEY
  const pre = optionalApiKeyPreHandler(apiKey)
  if (pre) {
    app.addHook('preHandler', pre)
  }

  await registerHealthRoutes(app, redisCache)
  await registerFeedbackRoutes(app, feedbackService)
  await registerFeedbackListRoutes(app, feedbackService)

  return app
}
