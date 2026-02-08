/**
 * TxScope - Get Analysis Status API Step
 * Check the status of an ongoing or completed analysis
 */

import { ApiRouteConfig, Handlers } from 'motia'
import { z } from 'zod'

export const config: ApiRouteConfig = {
  type: 'api',
  name: 'GetAnalysisStatus',
  description: 'Get the status and results of a transaction analysis',
  flows: ['tx-analysis'],
  method: 'GET',
  path: '/api/analysis/:id',
  responseSchema: {
    200: z.object({
      id: z.string(),
      status: z.string(),
      progress: z.number(),
      message: z.string(),
      result: z.any().optional(),
      error: z.string().optional(),
    }),
    404: z.object({
      error: z.string(),
    }),
  },
  emits: [],
  virtualSubscribes: ['analysis.status.available', 'tx.analysis.completed'],
}

export const handler: Handlers['GetAnalysisStatus'] = async (req, { logger, state }) => {
  const analysisId = req.pathParams.id as string

  logger.info('Fetching analysis status', { analysisId })

  // Get analysis from state
  const analysis = await state.get<{
    id: string
    status: string
    progress: number
    message: string
    result?: unknown
    error?: string
  }>('analyses', analysisId)

  if (!analysis) {
    return {
      status: 404,
      body: {
        error: `Analysis not found: ${analysisId}`,
      },
    }
  }

  return {
    status: 200,
    body: {
      id: analysis.id,
      status: analysis.status,
      progress: analysis.progress,
      message: analysis.message,
      result: analysis.result,
      error: analysis.error,
    },
  }
}
