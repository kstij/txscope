/**
 * TxScope - Fetch Transaction Trace Step
 * Event handler that fetches transaction data from RPC
 */

import { EventConfig, Handlers } from 'motia'
import { z } from 'zod'
import { createRpcService } from '../services/ethereum-rpc'

export const config: EventConfig = {
  type: 'event',
  name: 'FetchTransactionTrace',
  description: 'Fetch full transaction trace from blockchain RPC',
  flows: ['tx-analysis'],
  subscribes: ['tx.analysis.started'],
  emits: ['tx.trace.fetched', 'tx.analysis.failed'],
  input: z.object({
    analysisId: z.string(),
    transactionHash: z.string(),
    chain: z.string(),
    blockNumber: z.number().optional(),
    traceId: z.string(),
  }),
}

export const handler: Handlers['FetchTransactionTrace'] = async (input, { logger, emit, state }) => {
  const { analysisId, transactionHash, chain, traceId } = input

  logger.info('Fetching transaction trace', { analysisId, transactionHash, chain })

  try {
    // Update status
    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'fetching_trace',
      progress: 10,
      message: 'Fetching transaction data from blockchain...',
    })

    const rpcService = createRpcService(chain)

    // Fetch transaction, receipt, and trace in parallel
    const [transaction, receipt, trace] = await Promise.all([
      rpcService.getTransaction(transactionHash),
      rpcService.getTransactionReceipt(transactionHash),
      rpcService.getTransactionTrace(transactionHash).catch(err => {
        logger.warn('Failed to get trace, will use basic analysis', { error: err.message })
        return null
      }),
    ])

    if (!transaction || !receipt) {
      throw new Error(`Transaction not found: ${transactionHash}`)
    }

    // Get block timestamp
    const timestamp = await rpcService.getBlockTimestamp(
      typeof receipt.blockNumber === 'string' 
        ? parseInt(receipt.blockNumber, 16) 
        : receipt.blockNumber
    )

    logger.info('Transaction data fetched', { 
      hash: transactionHash,
      status: receipt.status,
      gasUsed: receipt.gasUsed,
      hasTrace: !!trace,
    })

    // Update progress
    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'trace_fetched',
      progress: 25,
      message: 'Transaction data retrieved, building call graph...',
    })

    // Emit trace fetched event
    await emit({
      topic: 'tx.trace.fetched',
      data: {
        analysisId,
        transactionHash,
        chain,
        transaction,
        receipt,
        trace,
        timestamp,
        traceId,
      },
    })

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    logger.error('Failed to fetch transaction trace', { error: errorMessage, analysisId })

    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'failed',
      progress: 0,
      message: 'Failed to fetch transaction data',
      error: errorMessage,
    })

    await emit({
      topic: 'tx.analysis.failed',
      data: {
        analysisId,
        error: errorMessage,
        traceId,
      },
    })
  }
}
