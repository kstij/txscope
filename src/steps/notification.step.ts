/**
 * TxScope - Notification Step
 * Handles completed and failed analysis events (logging, cleanup, etc.)
 */

import { EventConfig, Handlers } from 'motia'
import { z } from 'zod'

export const config: EventConfig = {
  type: 'event',
  name: 'AnalysisNotification',
  description: 'Handle analysis completion and failure notifications',
  flows: ['tx-analysis'],
  subscribes: ['tx.analysis.completed', 'tx.analysis.failed'],
  emits: [],
  input: z.object({
    analysisId: z.string(),
    result: z.any().optional(),
    error: z.string().optional(),
    traceId: z.string(),
  }),
}

export const handler: Handlers['AnalysisNotification'] = async (input, { logger }) => {
  const { analysisId, result, error, traceId } = input

  if (error) {
    logger.error('Transaction analysis failed', {
      analysisId,
      error,
      traceId,
    })
    
    // In production, you could:
    // - Send webhook notification
    // - Update external systems
    // - Trigger retry logic
    // - Send email alerts
  } else {
    logger.info('Transaction analysis completed successfully', {
      analysisId,
      intent: result?.intent?.category,
      protocol: result?.intent?.protocol,
      success: result?.transaction?.status === 'success',
      traceId,
    })

    // In production, you could:
    // - Cache results
    // - Update analytics
    // - Trigger webhooks
  }
}
