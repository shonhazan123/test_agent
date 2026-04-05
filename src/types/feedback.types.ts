import { z } from 'zod'

export const FeedbackStatus = {
  RECEIVED: 'RECEIVED',
  ANALYZING: 'ANALYZING',
  DONE: 'DONE',
  FAILED: 'FAILED',
} as const

export type FeedbackStatusValue = (typeof FeedbackStatus)[keyof typeof FeedbackStatus]

export const AnalysisResultSchema = z.object({
  sentiment: z.enum(['positive', 'neutral', 'negative']),
  feature_requests: z.array(
    z.object({
      title: z.string(),
      confidence: z.number().min(0).max(1),
    }),
  ),
  actionable_insight: z.string(),
})

export type AnalysisResult = z.infer<typeof AnalysisResultSchema>

export function formatFinalAnswer(result: AnalysisResult): string {
  const fr = result.feature_requests
    .map((f) => `${f.title} (${f.confidence.toFixed(1)})`)
    .join(', ')
  return `Sentiment: ${result.sentiment}. Feature requests: ${fr || 'none'}. Insight: ${result.actionable_insight}`
}
