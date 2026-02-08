/**
 * TxScope - Analyze State Changes Step
 * Detects token transfers, approvals, and other state changes
 */

import { EventConfig, Handlers } from 'motia'
import { z } from 'zod'
import { createRpcService } from '../services/ethereum-rpc'
import { createStateChangeAnalyzer } from '../services/state-analyzer'
import { createGasAttributionEngine } from '../services/gas-attribution'
import { CallFrame, TransactionInfo, TransactionLog } from '../types/transaction'

export const config: EventConfig = {
  type: 'event',
  name: 'AnalyzeStateChanges',
  description: 'Analyze state changes and gas usage from call graph',
  flows: ['tx-analysis'],
  subscribes: ['tx.callgraph.built'],
  emits: ['tx.state.analyzed', 'tx.analysis.failed'],
  input: z.object({
    analysisId: z.string(),
    chain: z.string(),
    transactionInfo: z.any(),
    callGraph: z.any(),
    logs: z.array(z.any()),
    traceId: z.string(),
  }),
}

export const handler: Handlers['AnalyzeStateChanges'] = async (input, { logger, emit, state }) => {
  const { analysisId, chain, transactionInfo, callGraph, logs, traceId } = input

  logger.info('Analyzing state changes', { analysisId })

  try {
    const rpcService = createRpcService(chain)
    const stateAnalyzer = createStateChangeAnalyzer(rpcService)
    const gasEngine = createGasAttributionEngine(rpcService)

    // Analyze state changes from call graph and logs
    const stateChanges = stateAnalyzer.analyzeStateChanges(
      callGraph as CallFrame,
      logs as TransactionLog[]
    )

    // Analyze gas usage
    const txInfo = transactionInfo as TransactionInfo
    const gasAnalysis = gasEngine.analyzeGas(
      callGraph as CallFrame,
      txInfo.gasLimit,
      txInfo.gasUsed
    )

    // Get summary
    const changeSummary = stateAnalyzer.getSummary(stateChanges)

    // Update status
    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'analyzing_state',
      progress: 60,
      message: 'State changes analyzed, generating explanation...',
    })

    logger.info('State analysis complete', {
      analysisId,
      stateChangeCount: stateChanges.length,
      changeSummary,
      gasUsed: gasAnalysis.totalGasUsed,
      inefficiencies: gasAnalysis.inefficiencies.length,
    })

    // Emit state analyzed event
    await emit({
      topic: 'tx.state.analyzed',
      data: {
        analysisId,
        chain,
        transactionInfo,
        callGraph,
        logs,
        stateChanges,
        gasAnalysis,
        traceId,
      },
    })

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    logger.error('Failed to analyze state changes', { error: errorMessage, analysisId })

    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'failed',
      progress: 0,
      message: 'Failed to analyze state changes',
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
