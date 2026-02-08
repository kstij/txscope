/**
 * TxScope - Generate Explanation Step
 * Uses AI to generate human-readable explanations
 */

import { EventConfig, Handlers } from 'motia'
import { z } from 'zod'
import { createAIExplanationEngine } from '../services/ai-explanation'
import { 
  CallFrame, 
  TransactionInfo, 
  TransactionLog, 
  StateChange, 
  GasAnalysis,
  TransactionAnalysis 
} from '../types/transaction'

export const config: EventConfig = {
  type: 'event',
  name: 'GenerateExplanation',
  description: 'Generate human-readable explanation using AI',
  flows: ['tx-analysis'],
  subscribes: ['tx.state.analyzed'],
  emits: ['tx.analysis.completed'],
  input: z.object({
    analysisId: z.string(),
    chain: z.string(),
    transactionInfo: z.any(),
    callGraph: z.any(),
    logs: z.array(z.any()),
    stateChanges: z.array(z.any()),
    gasAnalysis: z.any(),
    traceId: z.string(),
  }),
}

export const handler: Handlers['GenerateExplanation'] = async (input, { logger, emit, state }) => {
  const { analysisId, chain, transactionInfo, callGraph, logs, stateChanges, gasAnalysis, traceId } = input

  logger.info('Generating explanation', { analysisId })

  try {
    const aiEngine = createAIExplanationEngine()

    const txInfo = transactionInfo as TransactionInfo
    const callGraphTyped = callGraph as CallFrame
    const logsTyped = logs as TransactionLog[]
    const stateChangesTyped = stateChanges as StateChange[]
    const gasAnalysisTyped = gasAnalysis as GasAnalysis

    // Update status
    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'generating_explanation',
      progress: 80,
      message: 'Generating human-readable explanation...',
    })

    // Infer transaction intent
    const intent = aiEngine.inferIntent(callGraphTyped, logsTyped, stateChangesTyped)

    // Analyze failure if transaction failed
    const failure = txInfo.status === 'failed' 
      ? aiEngine.analyzeFailure(callGraphTyped, logsTyped)
      : undefined

    // Generate replay steps
    const replaySteps = aiEngine.generateReplaySteps(callGraphTyped, logsTyped, stateChangesTyped)

    // Generate explanations
    const explanation = await aiEngine.generateExplanation(
      txInfo,
      callGraphTyped,
      logsTyped,
      stateChangesTyped,
      gasAnalysisTyped,
      intent,
      failure
    )

    // Build complete analysis result
    const result: TransactionAnalysis = {
      transaction: txInfo,
      chain,
      callGraph: callGraphTyped,
      logs: logsTyped,
      stateChanges: stateChangesTyped,
      intent,
      gasAnalysis: gasAnalysisTyped,
      failure,
      explanation: {
        ...explanation,
        stepByStep: replaySteps,
      },
      analyzedAt: Date.now(),
      analysisVersion: '1.0.0',
    }

    // Update final status with result
    await state.set('analyses', analysisId, {
      id: analysisId,
      transactionHash: txInfo.hash,
      chain,
      status: 'completed',
      progress: 100,
      message: 'Analysis complete',
      result,
      completedAt: Date.now(),
    })

    logger.info('Analysis completed', {
      analysisId,
      intent: intent.category,
      protocol: intent.protocol,
      success: txInfo.status === 'success',
    })

    // Emit completion event
    await emit({
      topic: 'tx.analysis.completed',
      data: {
        analysisId,
        result,
        traceId,
      },
    })

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    logger.error('Failed to generate explanation', { error: errorMessage, analysisId })

    await state.set('analyses', analysisId, {
      ...(await state.get('analyses', analysisId)),
      status: 'failed',
      progress: 0,
      message: 'Failed to generate explanation',
      error: errorMessage,
    })
  }
}
