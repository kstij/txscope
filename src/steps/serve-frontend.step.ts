/**
 * TxScope - Serve Frontend Step
 * Serves the TxScope web UI
 */

import { ApiRouteConfig, Handlers } from 'motia'
import { z } from 'zod'
import { readFileSync } from 'fs'
import { join } from 'path'

export const config: ApiRouteConfig = {
  type: 'api',
  name: 'ServeFrontend',
  description: 'Serve the TxScope web UI',
  flows: ['system'],
  method: 'GET',
  path: '/app',
  emits: [],
}

export const handler: Handlers['ServeFrontend'] = async (req, { logger }) => {
  logger.info('Serving frontend')

  try {
    const htmlPath = join(process.cwd(), 'public', 'index.html')
    const html = readFileSync(htmlPath, 'utf-8')

    return {
      status: 200,
      headers: {
        'Content-Type': 'text/html',
      },
      body: html,
    }
  } catch (error) {
    logger.error('Failed to serve frontend', { error })
    return {
      status: 500,
      body: { error: 'Failed to load frontend' },
    }
  }
}
