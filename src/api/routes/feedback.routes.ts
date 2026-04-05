import type { FastifyInstance } from 'fastify'
import type { FeedbackService } from '../../services/feedback.service.js'

export async function registerFeedbackRoutes(
  app: FastifyInstance,
  service: FeedbackService,
): Promise<void> {
  app.post<{ Body: { task?: string } }>('/api/v1/task', async (request, reply) => {
    const task = request.body?.task
    if (typeof task !== 'string' || task.trim().length === 0) {
      return reply.status(400).send({ error: { message: 'task is required' } })
    }
    try {
      const result = await service.createAndRunTask(task)
      return result
    } catch (e) {
      const err = e as Error
      request.log.error(err)
      return reply.status(500).send({ error: { message: err.message } })
    }
  })

  app.get<{ Params: { id: string } }>('/api/v1/tasks/:id', async (request, reply) => {
    const row = await service.getTask(request.params.id)
    if (!row) {
      return reply.status(404).send({ error: { message: 'Task not found' } })
    }
    return service.toDetailResponse(row)
  })

  app.get<{ Params: { id: string } }>('/api/v1/tasks/:id/debug', async (request, reply) => {
    const row = await service.getTask(request.params.id)
    if (!row) {
      return reply.status(404).send({ error: { message: 'Task not found' } })
    }
    return service.toDebugResponse(row)
  })
}
