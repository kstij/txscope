/**
 * TxScope - Build Call Graph Step
 * Processes raw trace into structured call graph
 */

import { EventConfig, Handlers } from 'motia'
import { z } from 'zod'
import { createRpcService } from '../services/ethereum-rpc'
import { createCallGraphBuilder } from '../services/call-graph-builder'
import { TransactionInfo, RawTrace, TransactionReceipt, TransactionResponse } from '../types/transaction'

export const config: EventConfig = {
  type: 'event',
  name: 'BuildCallGraph',
  description: 'Build structured call graph from transaction trace',
  flows: ['tx-analysis'],
  subscribes: ['tx.trace.fetched'],
  emits: ['tx.callgraph.built', 'tx.analysis.failed'],
  input: z.object({
    analysisId: z.string(),
    transactionHash: z.string(),
    chain: z.string(),
    transaction: z.any(),
    receipt: z.any(),
    trace: z.any().nullable(),
    timestamp: z.number(),
    traceId: z.string(),
  }),
}

export const handler: Handlers['BuildCallGraph'] = async (input, { logger, emit, state }) => {
  const { analysisId, transactionHash, chain, transaction, receipt, trace, timestamp, traceId } = input

  logger.info('Building call graph', { analysisId })

  try {
    const rpcService = createRpcService(chain)
    const graphBuilder = createCallGraphBuilder(rpcService)

    // Build transaction info
    const txInfo: TransactionInfo = {
      hash: transactionHash,
      blockNumber: typeof receipt.blockNumber === 'string' 
        ? parseInt(receipt.blockNumber, 16) 
        : receipt.blockNumber,
      blockHash: receipt.blockHash,
      timestamp,
      from: transaction.from?.toLowerCase() || '',
      to: transaction.to?.toLowerCase() || null,
      value: transaction.value || '0x0',
      gasPrice: transaction.gasPrice || '0x0',
      gasLimit: rpcService.hexToNumber(transaction.gas),
      gasUsed: rpcService.hexToNumber(receipt.gasUsed),
      nonce: typeof transaction.nonce === 'string' 
        ? parseInt(transaction.nonce, 16) 
        : transaction.nonce,
      status: receipt.status === '0x1' ? 'success' : 'failed',
      type: typeof transaction.type === 'string' 
        ? parseInt(transaction.type, 16) 
        : (transaction.type || 0),
    }

    // Build call graph from trace or create basic one
    let callGraph
    if (trace) {
      callGraph = graphBuilder.buildCallGraph(trace as RawTrace)
    } else {
      // Create basic call graph from transaction data
      const { selector, name } = rpcService.decodeFunctionSignature(transaction.input)
      callGraph = {
        id: 'call_0',
        type: transaction.to ? 'CALL' : 'CREATE',
        from: transaction.from?.toLowerCase() || '',
        to: transaction.to?.toLowerCase() || '',
        value: transaction.value || '0x0',
        gas: transaction.gas || '0x0',
        gasUsed: receipt.gasUsed || '0x0',
        input: transaction.input || '0x',
        output: '0x',
        error: receipt.status === '0x0' ? 'Transaction reverted' : undefined,
        depth: 0,
        functionName: name,
        calls: [],
      }
    }

    // Process logs
    const logs = graphBuilder.processLogs(receipt.logs || [])

    // Update status
    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'building_graph',
      progress: 40,
      message: 'Call graph built, analyzing state changes...',
    })

    logger.info('Call graph built', { 
      analysisId,
      callCount: graphBuilder.flattenCallGraph(callGraph).length,
      logCount: logs.length,
      maxDepth: graphBuilder.getMaxDepth(callGraph),
    })

    // Emit call graph built event
    await emit({
      topic: 'tx.callgraph.built',
      data: {
        analysisId,
        chain,
        transactionInfo: txInfo,
        callGraph,
        logs,
        traceId,
      },
    })

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    logger.error('Failed to build call graph', { error: errorMessage, analysisId })

    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'failed',
      progress: 0,
      message: 'Failed to process transaction',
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
