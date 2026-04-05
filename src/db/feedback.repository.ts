import type { Feedback, Prisma } from '@prisma/client'
import { Prisma as PrismaNs } from '@prisma/client'
import { prisma } from './prisma.js'

export class FeedbackRepository {
  async createReceived(content: string, contentHash: string): Promise<Feedback> {
    return prisma.feedback.create({
      data: {
        content,
        contentHash,
        status: 'RECEIVED',
      },
    })
  }

  async markDone(
    id: string,
    data: {
      rawResponse: string | null
      analysisResult: Prisma.InputJsonValue
      traceJson: Prisma.InputJsonValue
      observabilityJson: Prisma.InputJsonValue
      latencyMs: number
      totalCachedTokens: number | null
      totalInputTokens: number | null
      totalOutputTokens: number | null
    },
  ): Promise<Feedback> {
    return prisma.feedback.update({
      where: { id },
      data: {
        status: 'DONE',
        rawResponse: data.rawResponse,
        analysisResult: data.analysisResult,
        traceJson: data.traceJson,
        observabilityJson: data.observabilityJson,
        latencyMs: data.latencyMs,
        totalCachedTokens: data.totalCachedTokens,
        totalInputTokens: data.totalInputTokens,
        totalOutputTokens: data.totalOutputTokens,
        errorMessage: null,
        completedAt: new Date(),
      },
    })
  }

  async markFailed(
    id: string,
    data: {
      rawResponse: string | null
      errorMessage: string
      traceJson: Prisma.InputJsonValue | null
      observabilityJson: Prisma.InputJsonValue | null
    },
  ): Promise<Feedback> {
    return prisma.feedback.update({
      where: { id },
      data: {
        status: 'FAILED',
        rawResponse: data.rawResponse,
        errorMessage: data.errorMessage,
        traceJson: data.traceJson ?? undefined,
        observabilityJson: data.observabilityJson ?? undefined,
        completedAt: new Date(),
      },
    })
  }

  async findByContentHash(contentHash: string): Promise<Feedback | null> {
    return prisma.feedback.findUnique({ where: { contentHash } })
  }

  async getById(id: string): Promise<Feedback | null> {
    return prisma.feedback.findUnique({ where: { id } })
  }

  /** Atomically claim a RECEIVED row for analysis. Returns true if this worker owns the job. */
  async tryClaimForAnalyzing(id: string): Promise<boolean> {
    const r = await prisma.feedback.updateMany({
      where: { id, status: 'RECEIVED' },
      data: { status: 'ANALYZING' },
    })
    return r.count === 1
  }

  async listAll(): Promise<Feedback[]> {
    return prisma.feedback.findMany({ orderBy: { createdAt: 'desc' } })
  }

  async resetFailedToReceived(id: string): Promise<Feedback | null> {
    const row = await prisma.feedback.findUnique({ where: { id } })
    if (!row || row.status !== 'FAILED') return null
    return prisma.feedback.update({
      where: { id },
      data: {
        status: 'RECEIVED',
        errorMessage: null,
        rawResponse: null,
        analysisResult: PrismaNs.JsonNull,
        traceJson: PrismaNs.JsonNull,
        observabilityJson: PrismaNs.JsonNull,
        latencyMs: null,
        totalCachedTokens: null,
        totalInputTokens: null,
        totalOutputTokens: null,
        completedAt: null,
      },
    })
  }
}
