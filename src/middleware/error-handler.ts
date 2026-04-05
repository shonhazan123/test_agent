import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'

export function registerErrorHandler(app: {
  setErrorHandler: (
    fn: (error: FastifyError, request: FastifyRequest, reply: FastifyReply) => void,
  ) => void
}): void {
  app.setErrorHandler((error: FastifyError, _request, reply) => {
    const statusCode = error.statusCode ?? 500
    const message = error.message || 'Internal Server Error'
    void reply.status(statusCode).send({
      error: { message },
      ...(statusCode >= 500 ? {} : { detail: message }),
    })
  })
}
