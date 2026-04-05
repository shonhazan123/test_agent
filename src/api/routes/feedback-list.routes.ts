import type { FastifyInstance } from 'fastify'
import type { FeedbackService } from '../../services/feedback.service.js'

export async function registerFeedbackListRoutes(
  app: FastifyInstance,
  service: FeedbackService,
): Promise<void> {
  app.get('/api/v1/feedback', async () => service.listFeedback())

  app.post<{ Params: { id: string } }>('/api/v1/feedback/:id/retry', async (request, reply) => {
    const ok = await service.retry(request.params.id)
    if (!ok) {
      return reply.status(404).send({ error: { message: 'Feedback not found or not FAILED' } })
    }
    return { ok: true, status: 'RECEIVED' }
  })
}
