/**
 * TxScope - Health Check API Step
 */

import { ApiRouteConfig, Handlers } from 'motia'
import { z } from 'zod'

export const config: ApiRouteConfig = {
  type: 'api',
  name: 'HealthCheck',
  description: 'Health check endpoint for TxScope',
  flows: ['system'],
  method: 'GET',
  path: '/api/health',
  responseSchema: {
    200: z.object({
      status: z.string(),
      version: z.string(),
      timestamp: z.number(),
      services: z.object({
        ethereum: z.string(),
        ai: z.string(),
      }),
    }),
  },
  emits: [],
}

export const handler: Handlers['HealthCheck'] = async (_req, { logger }) => {
  logger.info('Health check requested')

  return {
    status: 200,
    body: {
      status: 'healthy',
      version: '1.0.0',
      timestamp: Date.now(),
      services: {
        ethereum: process.env.ETHEREUM_RPC_URL ? 'configured' : 'using-public-rpc',
        ai: process.env.OPENAI_API_KEY ? 'configured' : 'rule-based-fallback',
      },
    },
  }
}
