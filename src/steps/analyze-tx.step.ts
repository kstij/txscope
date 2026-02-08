/**
 * TxScope - Analyze Transaction API Step
 * Main entry point for transaction analysis
 */

import { ApiRouteConfig, Handlers } from 'motia'
import { z } from 'zod'
import { analyzeRequestSchema } from '../types/transaction'

export const config: ApiRouteConfig = {
  type: 'api',
  name: 'AnalyzeTransaction',
  description: 'Analyze a blockchain transaction and explain what happened',
  flows: ['tx-analysis'],
  method: 'POST',
  path: '/api/analyze',
  bodySchema: analyzeRequestSchema,
  responseSchema: {
    200: z.object({
      id: z.string(),
      status: z.string(),
      message: z.string(),
    }),
    400: z.object({
      error: z.string(),
    }),
  },
  emits: ['tx.analysis.started'],
  virtualEmits: ['analysis.status.available'],
}

export const handler: Handlers['AnalyzeTransaction'] = async (req, { logger, traceId, emit, state }) => {
  const { transactionHash, chain, blockNumber } = req.body

  logger.info('Starting transaction analysis', { transactionHash, chain, traceId })

  // Generate analysis ID
  const analysisId = `analysis_${Date.now()}_${transactionHash.slice(0, 10)}`

  // Initialize analysis state
  await state.set('analyses', analysisId, {
    id: analysisId,
    transactionHash,
    chain,
    blockNumber,
    status: 'pending',
    progress: 0,
    message: 'Analysis started',
    startedAt: Date.now(),
    traceId,
  })

  // Emit event to start the analysis workflow
  await emit({
    topic: 'tx.analysis.started',
    data: {
      analysisId,
      transactionHash,
      chain,
      blockNumber,
      traceId,
    },
  })

  logger.info('Analysis job queued', { analysisId })

  return {
    status: 200,
    body: {
      id: analysisId,
      status: 'pending',
      message: 'Transaction analysis started. Use the analysis ID to check status.',
    },
  }
}
