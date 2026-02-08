/**
 * TxScope - AI Explanation Engine
 * Generates human-readable explanations using LLM
 */

import { 
  TransactionAnalysis, 
  TransactionInfo, 
  TransactionIntent, 
  FailureAnalysis,
  ReplayStep,
  CallFrame,
  TransactionLog,
  StateChange,
  GasAnalysis 
} from '../types/transaction'
import { KNOWN_CONTRACTS, KNOWN_FUNCTION_SIGNATURES } from './ethereum-rpc'

// Supported LLM providers
type LLMProvider = 'openai' | 'anthropic' | 'local'

interface LLMConfig {
  provider: LLMProvider
  apiKey?: string
  model?: string
  baseUrl?: string
}

export class AIExplanationEngine {
  private config: LLMConfig

  constructor(config?: Partial<LLMConfig>) {
    this.config = {
      provider: (process.env.LLM_PROVIDER as LLMProvider) || 'openai',
      apiKey: process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY,
      model: process.env.LLM_MODEL || 'gpt-4o-mini',
      baseUrl: process.env.LLM_BASE_URL,
      ...config,
    }
  }

  /**
   * Infer transaction intent from call graph and logs
   */
  inferIntent(
    callGraph: CallFrame,
    logs: TransactionLog[],
    stateChanges: StateChange[]
  ): TransactionIntent {
    // Analyze the top-level call
    const topContract = KNOWN_CONTRACTS[callGraph.to?.toLowerCase() || '']
    const functionName = callGraph.functionName?.toLowerCase() || ''
    
    // Check for common patterns
    if (this.isSwap(functionName, topContract?.protocol, logs)) {
      return {
        category: 'swap',
        protocol: topContract?.protocol || this.detectProtocol(callGraph),
        action: 'Token Swap',
        summary: this.generateSwapSummary(logs, stateChanges),
      }
    }

    if (this.isTransfer(functionName, stateChanges)) {
      const hasNFT = stateChanges.some(s => s.type === 'NFT_TRANSFER')
      return {
        category: hasNFT ? 'nft' : 'transfer',
        action: hasNFT ? 'NFT Transfer' : 'Token Transfer',
        summary: this.generateTransferSummary(stateChanges),
      }
    }

    if (this.isMint(functionName, logs)) {
      return {
        category: 'mint',
        protocol: topContract?.protocol,
        action: 'Token/NFT Mint',
        summary: this.generateMintSummary(logs, stateChanges),
      }
    }

    if (this.isApproval(functionName)) {
      return {
        category: 'approve',
        action: 'Token Approval',
        summary: this.generateApprovalSummary(stateChanges),
      }
    }

    if (this.isStaking(functionName, topContract?.protocol)) {
      const isUnstake = functionName.includes('unstake') || functionName.includes('withdraw')
      return {
        category: isUnstake ? 'unstake' : 'stake',
        protocol: topContract?.protocol,
        action: isUnstake ? 'Unstake/Withdraw' : 'Stake/Deposit',
        summary: this.generateStakingSummary(stateChanges, isUnstake),
      }
    }

    if (this.isGovernance(functionName)) {
      return {
        category: 'governance',
        protocol: topContract?.protocol,
        action: 'Governance Action',
        summary: 'Executed a governance action (vote, propose, or delegate)',
      }
    }

    // Default to contract interaction
    return {
      category: 'contract_interaction',
      protocol: topContract?.protocol,
      action: callGraph.functionName || 'Contract Interaction',
      summary: `Interacted with ${topContract?.name || 'contract'} via ${callGraph.functionName || 'unknown function'}`,
    }
  }

  /**
   * Analyze failure if transaction reverted
   */
  analyzeFailure(callGraph: CallFrame, logs: TransactionLog[]): FailureAnalysis | undefined {
    // Find the failed call
    const failedCall = this.findFirstFailure(callGraph)
    if (!failedCall) return undefined

    const contractInfo = KNOWN_CONTRACTS[failedCall.to?.toLowerCase() || '']
    
    return {
      failedAtCall: failedCall.id,
      revertReason: failedCall.revertReason,
      decodedError: this.decodeError(failedCall.revertReason || ''),
      rootCause: this.determineRootCause(failedCall, callGraph),
      suggestion: this.suggestFix(failedCall, contractInfo),
    }
  }

  /**
   * Generate step-by-step replay
   */
  generateReplaySteps(
    callGraph: CallFrame,
    logs: TransactionLog[],
    stateChanges: StateChange[]
  ): ReplayStep[] {
    const steps: ReplayStep[] = []
    let stepNumber = 1

    // Add call graph steps
    this.addCallSteps(callGraph, steps, stepNumber)
    stepNumber = steps.length + 1

    // Interleave state changes
    for (const change of stateChanges) {
      steps.push({
        stepNumber: stepNumber++,
        callId: change.callId,
        title: this.getStateChangeTitle(change),
        description: change.description,
        type: 'state_change',
        gasUsed: 0,
        success: true,
        details: { change },
      })
    }

    // Sort by logical order (approximation based on call IDs)
    return steps.sort((a, b) => {
      const aNum = parseInt(a.callId.replace(/\D/g, '') || '0')
      const bNum = parseInt(b.callId.replace(/\D/g, '') || '0')
      return aNum - bNum
    }).map((step, idx) => ({ ...step, stepNumber: idx + 1 }))
  }

  /**
   * Generate complete explanation
   */
  async generateExplanation(
    transaction: TransactionInfo,
    callGraph: CallFrame,
    logs: TransactionLog[],
    stateChanges: StateChange[],
    gasAnalysis: GasAnalysis,
    intent: TransactionIntent,
    failure?: FailureAnalysis
  ): Promise<{
    summary: string
    technicalDetails: string
    forBeginners: string
  }> {
    // Generate summary
    const summary = this.generateSummary(transaction, intent, failure, gasAnalysis)
    
    // Generate technical details
    const technicalDetails = this.generateTechnicalDetails(callGraph, gasAnalysis, stateChanges)
    
    // Generate beginner-friendly explanation
    const forBeginners = this.generateBeginnerExplanation(intent, stateChanges, failure)

    // If LLM is available, enhance explanations
    if (this.config.apiKey) {
      try {
        const enhanced = await this.enhanceWithLLM(summary, technicalDetails, forBeginners, {
          transaction,
          intent,
          failure,
          stateChanges: stateChanges.slice(0, 10), // Limit for context
        })
        return enhanced
      } catch (error) {
        console.warn('LLM enhancement failed, using rule-based explanation:', error)
      }
    }

    return { summary, technicalDetails, forBeginners }
  }

  // ========== Private Helper Methods ==========

  private isSwap(functionName: string, protocol?: string, logs?: TransactionLog[]): boolean {
    const swapKeywords = ['swap', 'exchange', 'trade']
    const hasSwapEvent = logs?.some(l => l.eventName === 'Swap')
    return swapKeywords.some(k => functionName.includes(k)) || 
           protocol === 'Uniswap' || 
           hasSwapEvent === true
  }

  private isTransfer(functionName: string, stateChanges: StateChange[]): boolean {
    return functionName === 'transfer' || 
           functionName === 'transferfrom' ||
           stateChanges.some(s => s.type === 'TOKEN_TRANSFER' || s.type === 'ETH_TRANSFER')
  }

  private isMint(functionName: string, logs?: TransactionLog[]): boolean {
    const mintKeywords = ['mint', 'claim']
    const hasMintEvent = logs?.some(l => l.eventName === 'Mint' || l.eventName === 'Transfer')
    return mintKeywords.some(k => functionName.includes(k))
  }

  private isApproval(functionName: string): boolean {
    return functionName === 'approve' || functionName.includes('approval')
  }

  private isStaking(functionName: string, protocol?: string): boolean {
    const stakingKeywords = ['stake', 'deposit', 'unstake', 'withdraw', 'lock']
    return stakingKeywords.some(k => functionName.includes(k))
  }

  private isGovernance(functionName: string): boolean {
    const govKeywords = ['vote', 'propose', 'delegate', 'queue', 'execute']
    return govKeywords.some(k => functionName.includes(k))
  }

  private detectProtocol(callGraph: CallFrame): string | undefined {
    const allContracts = this.getAllContracts(callGraph)
    for (const addr of allContracts) {
      const info = KNOWN_CONTRACTS[addr.toLowerCase()]
      if (info?.protocol) return info.protocol
    }
    return undefined
  }

  private getAllContracts(frame: CallFrame): string[] {
    const contracts = [frame.to]
    if (frame.calls) {
      for (const child of frame.calls) {
        contracts.push(...this.getAllContracts(child))
      }
    }
    return contracts.filter(Boolean) as string[]
  }

  private generateSwapSummary(logs: TransactionLog[], stateChanges: StateChange[]): string {
    const transfers = stateChanges.filter(s => s.type === 'TOKEN_TRANSFER')
    if (transfers.length >= 2) {
      const sent = transfers.find(t => t.from !== t.to)
      const received = transfers.find(t => t !== sent)
      if (sent && received) {
        return `Swapped ${sent.amount} ${sent.tokenSymbol || 'tokens'} for ${received.amount} ${received.tokenSymbol || 'tokens'}`
      }
    }
    return 'Executed a token swap'
  }

  private generateTransferSummary(stateChanges: StateChange[]): string {
    const transfer = stateChanges.find(s => s.type === 'TOKEN_TRANSFER' || s.type === 'ETH_TRANSFER')
    if (transfer) {
      const asset = transfer.type === 'ETH_TRANSFER' ? 'ETH' : (transfer.tokenSymbol || 'tokens')
      return `Transferred ${transfer.amount} ${asset}`
    }
    return 'Executed a transfer'
  }

  private generateMintSummary(logs: TransactionLog[], stateChanges: StateChange[]): string {
    const nftTransfer = stateChanges.find(s => s.type === 'NFT_TRANSFER')
    if (nftTransfer) {
      return `Minted NFT #${nftTransfer.tokenId}`
    }
    return 'Minted new tokens'
  }

  private generateApprovalSummary(stateChanges: StateChange[]): string {
    const approval = stateChanges.find(s => s.type === 'TOKEN_APPROVAL')
    if (approval) {
      return `Approved ${approval.to} to spend ${approval.amount} ${approval.tokenSymbol || 'tokens'}`
    }
    return 'Approved token spending'
  }

  private generateStakingSummary(stateChanges: StateChange[], isUnstake: boolean): string {
    const transfer = stateChanges.find(s => s.type === 'TOKEN_TRANSFER')
    if (transfer) {
      const action = isUnstake ? 'Unstaked' : 'Staked'
      return `${action} ${transfer.amount} ${transfer.tokenSymbol || 'tokens'}`
    }
    return isUnstake ? 'Withdrawn staked tokens' : 'Staked tokens'
  }

  private findFirstFailure(frame: CallFrame): CallFrame | undefined {
    if (frame.error) return frame
    if (frame.calls) {
      for (const child of frame.calls) {
        const failed = this.findFirstFailure(child)
        if (failed) return failed
      }
    }
    return undefined
  }

  private decodeError(revertReason: string): string {
    if (!revertReason) return 'Unknown error'
    
    // Common revert messages
    const commonErrors: Record<string, string> = {
      'insufficient balance': 'The account does not have enough tokens',
      'insufficient allowance': 'The contract is not approved to spend enough tokens',
      'transfer amount exceeds balance': 'Trying to transfer more than available',
      'expired': 'The transaction deadline has passed',
      'slippage': 'Price moved too much between submission and execution',
      'paused': 'The contract is currently paused',
    }

    const lower = revertReason.toLowerCase()
    for (const [key, explanation] of Object.entries(commonErrors)) {
      if (lower.includes(key)) return explanation
    }

    return revertReason
  }

  private determineRootCause(failedCall: CallFrame, fullGraph: CallFrame): string {
    const functionName = failedCall.functionName || 'Unknown function'
    const contractInfo = KNOWN_CONTRACTS[failedCall.to?.toLowerCase() || '']
    
    if (failedCall.revertReason?.toLowerCase().includes('insufficient')) {
      return `Insufficient balance or allowance when calling ${functionName}`
    }
    
    if (failedCall.revertReason?.toLowerCase().includes('slippage')) {
      return 'Price slippage exceeded the allowed tolerance'
    }

    return `The call to ${functionName} at ${contractInfo?.name || failedCall.to} reverted`
  }

  private suggestFix(failedCall: CallFrame, contractInfo?: { name: string; protocol?: string }): string {
    const reason = failedCall.revertReason?.toLowerCase() || ''
    
    if (reason.includes('insufficient balance')) {
      return 'Ensure you have enough tokens before executing this transaction'
    }
    
    if (reason.includes('insufficient allowance')) {
      return 'Approve the contract to spend your tokens first'
    }
    
    if (reason.includes('slippage') || reason.includes('price')) {
      return 'Try increasing your slippage tolerance or execute the transaction faster'
    }
    
    if (reason.includes('expired') || reason.includes('deadline')) {
      return 'The transaction took too long - try again with a fresh transaction'
    }

    return 'Review the transaction parameters and try again'
  }

  private addCallSteps(frame: CallFrame, steps: ReplayStep[], startNum: number): void {
    const contractInfo = KNOWN_CONTRACTS[frame.to?.toLowerCase() || '']
    
    steps.push({
      stepNumber: startNum + steps.length,
      callId: frame.id,
      title: frame.functionName || contractInfo?.name || 'Contract Call',
      description: `Called ${frame.functionName || 'function'} on ${contractInfo?.name || this.shortenAddress(frame.to)}`,
      type: frame.error ? 'error' : 'call',
      gasUsed: parseInt(frame.gasUsed, 16) || 0,
      success: !frame.error,
      details: {
        from: frame.from,
        to: frame.to,
        value: frame.value,
        error: frame.error,
      },
    })

    if (frame.calls) {
      for (const child of frame.calls) {
        this.addCallSteps(child, steps, startNum)
      }
    }
  }

  private getStateChangeTitle(change: StateChange): string {
    switch (change.type) {
      case 'ETH_TRANSFER': return 'ETH Transfer'
      case 'TOKEN_TRANSFER': return `${change.tokenSymbol || 'Token'} Transfer`
      case 'TOKEN_APPROVAL': return `${change.tokenSymbol || 'Token'} Approval`
      case 'NFT_TRANSFER': return 'NFT Transfer'
      case 'NFT_APPROVAL': return 'NFT Approval'
      case 'CONTRACT_CREATION': return 'Contract Created'
      case 'CONTRACT_DESTRUCTION': return 'Contract Destroyed'
      default: return 'State Change'
    }
  }

  private generateSummary(
    tx: TransactionInfo,
    intent: TransactionIntent,
    failure: FailureAnalysis | undefined,
    gasAnalysis: GasAnalysis
  ): string {
    const status = failure ? '❌ FAILED' : '✅ SUCCESS'
    
    let summary = `${status}: ${intent.summary}`
    
    if (intent.protocol) {
      summary += ` via ${intent.protocol}`
    }
    
    summary += `\n\nGas used: ${gasAnalysis.totalGasUsed.toLocaleString()} (${gasAnalysis.gasEfficiency}% of limit)`
    
    if (failure) {
      summary += `\n\n⚠️ Failure reason: ${failure.rootCause}`
    }
    
    return summary
  }

  private generateTechnicalDetails(
    callGraph: CallFrame,
    gasAnalysis: GasAnalysis,
    stateChanges: StateChange[]
  ): string {
    let details = '## Call Hierarchy\n\n'
    details += this.formatCallTree(callGraph, 0)
    
    details += '\n\n## Gas Breakdown\n\n'
    const topConsumers = gasAnalysis.breakdown
      .sort((a, b) => b.gasUsed - a.gasUsed)
      .slice(0, 5)
    
    for (const consumer of topConsumers) {
      details += `- ${consumer.functionName || 'Unknown'}: ${consumer.gasUsed.toLocaleString()} gas (${consumer.gasPercentage}%)\n`
    }

    details += '\n\n## State Changes\n\n'
    for (const change of stateChanges.slice(0, 10)) {
      details += `- ${change.description}\n`
    }

    return details
  }

  private formatCallTree(frame: CallFrame, indent: number): string {
    const prefix = '  '.repeat(indent)
    const status = frame.error ? '❌' : '✅'
    const contractInfo = KNOWN_CONTRACTS[frame.to?.toLowerCase() || '']
    
    let result = `${prefix}${status} ${frame.functionName || contractInfo?.name || 'call'} → ${this.shortenAddress(frame.to)}\n`
    
    if (frame.calls) {
      for (const child of frame.calls) {
        result += this.formatCallTree(child, indent + 1)
      }
    }
    
    return result
  }

  private generateBeginnerExplanation(
    intent: TransactionIntent,
    stateChanges: StateChange[],
    failure?: FailureAnalysis
  ): string {
    let explanation = ''

    // Start with what was attempted
    switch (intent.category) {
      case 'swap':
        explanation = '🔄 **What happened?**\nYou tried to exchange one cryptocurrency for another, like trading dollars for euros but with digital currencies.\n\n'
        break
      case 'transfer':
        explanation = '📤 **What happened?**\nYou sent cryptocurrency from your wallet to another address, similar to sending money to a friend.\n\n'
        break
      case 'approve':
        explanation = '🔐 **What happened?**\nYou gave permission to a smart contract to use some of your tokens. This is like giving someone limited access to your bank account for specific transactions.\n\n'
        break
      case 'mint':
        explanation = '✨ **What happened?**\nYou created new tokens or NFTs. Think of it like printing new collectible cards.\n\n'
        break
      case 'stake':
        explanation = '🏦 **What happened?**\nYou locked up your tokens to earn rewards, similar to putting money in a savings account.\n\n'
        break
      default:
        explanation = '🔗 **What happened?**\nYou interacted with a smart contract on the blockchain.\n\n'
    }

    // Add what changed
    if (stateChanges.length > 0) {
      explanation += '**What changed?**\n'
      for (const change of stateChanges.slice(0, 3)) {
        explanation += `• ${change.description}\n`
      }
      explanation += '\n'
    }

    // Add failure explanation if applicable
    if (failure) {
      explanation += '❌ **Why did it fail?**\n'
      explanation += `${this.decodeError(failure.revertReason || '')}\n\n`
      explanation += '💡 **What to do next?**\n'
      explanation += failure.suggestion
    }

    return explanation
  }

  private async enhanceWithLLM(
    summary: string,
    technicalDetails: string,
    forBeginners: string,
    context: object
  ): Promise<{ summary: string; technicalDetails: string; forBeginners: string }> {
    // This would call the actual LLM API
    // For now, return the rule-based versions
    // In production, you would implement OpenAI/Anthropic API calls here
    
    const prompt = `You are TxScope, an AI that explains blockchain transactions to users.
Given the following transaction analysis, enhance the explanations to be clearer and more helpful.
Keep the same structure but improve clarity and add any missing context.

Current Summary: ${summary}
Current Beginner Explanation: ${forBeginners}
Context: ${JSON.stringify(context)}

Return improved versions of summary, technicalDetails, and forBeginners.`

    // Placeholder for actual LLM call
    // const response = await this.callLLM(prompt)
    
    return { summary, technicalDetails, forBeginners }
  }

  private shortenAddress(address: string | undefined): string {
    if (!address || address.length < 10) return address || 'Unknown'
    return `${address.slice(0, 6)}...${address.slice(-4)}`
  }
}

export const createAIExplanationEngine = (config?: Partial<LLMConfig>) => new AIExplanationEngine(config)
