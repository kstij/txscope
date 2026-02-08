/**
 * TxScope - Gas Attribution Engine
 * Analyzes and attributes gas usage to each internal call
 */

import { CallFrame, GasAnalysis, GasBreakdown, GasInefficiency } from '../types/transaction'
import { EthereumRpcService, KNOWN_CONTRACTS } from './ethereum-rpc'

export class GasAttributionEngine {
  private rpcService: EthereumRpcService
  private readonly EXPENSIVE_THRESHOLD = 50000 // Gas above this is considered expensive
  private readonly HIGH_DEPTH_THRESHOLD = 5 // Depth above this may indicate inefficiency

  constructor(rpcService: EthereumRpcService) {
    this.rpcService = rpcService
  }

  /**
   * Analyze gas usage for a transaction
   */
  analyzeGas(callGraph: CallFrame, gasLimit: number, gasUsed: number): GasAnalysis {
    const breakdown = this.buildBreakdown(callGraph, gasUsed)
    const inefficiencies = this.findInefficiencies(callGraph, breakdown)
    const recommendations = this.generateRecommendations(breakdown, inefficiencies)

    return {
      totalGasUsed: gasUsed,
      totalGasLimit: gasLimit,
      gasEfficiency: Math.round((gasUsed / gasLimit) * 100),
      breakdown,
      inefficiencies,
      recommendations,
    }
  }

  /**
   * Build gas breakdown for each call
   */
  private buildBreakdown(frame: CallFrame, totalGas: number, result: GasBreakdown[] = []): GasBreakdown[] {
    const gasUsed = this.rpcService.hexToNumber(frame.gasUsed)
    const contractInfo = KNOWN_CONTRACTS[frame.to?.toLowerCase() || '']

    result.push({
      callId: frame.id,
      functionName: frame.functionName || contractInfo?.name,
      contractAddress: frame.to,
      gasUsed,
      gasPercentage: Math.round((gasUsed / totalGas) * 100),
      depth: frame.depth,
      isExpensive: gasUsed > this.EXPENSIVE_THRESHOLD,
    })

    // Recursively process nested calls
    if (frame.calls) {
      for (const child of frame.calls) {
        this.buildBreakdown(child, totalGas, result)
      }
    }

    return result
  }

  /**
   * Find gas inefficiencies in the call graph
   */
  private findInefficiencies(frame: CallFrame, breakdown: GasBreakdown[]): GasInefficiency[] {
    const inefficiencies: GasInefficiency[] = []
    
    // Check for failed subcalls
    this.findFailedCalls(frame, inefficiencies)
    
    // Check for redundant calls (same function called multiple times)
    this.findRedundantCalls(breakdown, inefficiencies)
    
    // Check for deep call chains
    this.findDeepChains(breakdown, inefficiencies)
    
    // Check for expensive storage operations
    this.findExpensiveOperations(breakdown, inefficiencies)

    return inefficiencies
  }

  /**
   * Find failed subcalls that wasted gas
   */
  private findFailedCalls(frame: CallFrame, inefficiencies: GasInefficiency[]): void {
    if (frame.error) {
      const gasUsed = this.rpcService.hexToNumber(frame.gasUsed)
      inefficiencies.push({
        type: 'FAILED_SUBCALL',
        description: `Failed call to ${this.shortenAddress(frame.to)} wasted gas: ${frame.revertReason || frame.error}`,
        gasWasted: gasUsed,
        callId: frame.id,
      })
    }

    if (frame.calls) {
      for (const child of frame.calls) {
        this.findFailedCalls(child, inefficiencies)
      }
    }
  }

  /**
   * Find redundant calls to the same function
   */
  private findRedundantCalls(breakdown: GasBreakdown[], inefficiencies: GasInefficiency[]): void {
    const functionCalls = new Map<string, GasBreakdown[]>()
    
    for (const item of breakdown) {
      if (!item.functionName) continue
      const key = `${item.contractAddress}_${item.functionName}`
      const existing = functionCalls.get(key) || []
      existing.push(item)
      functionCalls.set(key, existing)
    }

    for (const [key, calls] of functionCalls) {
      if (calls.length > 2) {
        const totalGas = calls.reduce((sum, c) => sum + c.gasUsed, 0)
        inefficiencies.push({
          type: 'REDUNDANT_CALL',
          description: `Function "${calls[0].functionName}" called ${calls.length} times, consider caching or batching`,
          gasWasted: Math.round(totalGas * 0.3), // Estimate 30% could be saved
          callId: calls[0].callId,
        })
      }
    }
  }

  /**
   * Find deep call chains that may indicate inefficiency
   */
  private findDeepChains(breakdown: GasBreakdown[], inefficiencies: GasInefficiency[]): void {
    const maxDepth = Math.max(...breakdown.map(b => b.depth))
    
    if (maxDepth > this.HIGH_DEPTH_THRESHOLD) {
      const deepCalls = breakdown.filter(b => b.depth > this.HIGH_DEPTH_THRESHOLD)
      const deepGas = deepCalls.reduce((sum, c) => sum + c.gasUsed, 0)
      
      inefficiencies.push({
        type: 'LOOP_INEFFICIENCY',
        description: `Deep call chain detected (depth ${maxDepth}), may indicate complex or inefficient logic`,
        gasWasted: Math.round(deepGas * 0.1), // Estimate 10% overhead
        callId: deepCalls[0]?.callId || '',
      })
    }
  }

  /**
   * Find expensive operations
   */
  private findExpensiveOperations(breakdown: GasBreakdown[], inefficiencies: GasInefficiency[]): void {
    // Find calls that use >30% of total gas
    const totalGas = breakdown.reduce((sum, b) => sum + b.gasUsed, 0)
    
    for (const item of breakdown) {
      if (item.gasPercentage > 30 && item.depth > 0) {
        item.isExpensive = true
        item.inefficiencyReason = `Uses ${item.gasPercentage}% of total gas`
        
        inefficiencies.push({
          type: 'EXPENSIVE_STORAGE',
          description: `${item.functionName || 'Unknown function'} at ${this.shortenAddress(item.contractAddress)} consumed ${item.gasPercentage}% of gas`,
          gasWasted: 0, // Not necessarily wasted, just expensive
          callId: item.callId,
        })
      }
    }
  }

  /**
   * Generate optimization recommendations
   */
  private generateRecommendations(breakdown: GasBreakdown[], inefficiencies: GasInefficiency[]): string[] {
    const recommendations: string[] = []

    // Analyze inefficiency types
    const hasFailedCalls = inefficiencies.some(i => i.type === 'FAILED_SUBCALL')
    const hasRedundantCalls = inefficiencies.some(i => i.type === 'REDUNDANT_CALL')
    const hasDeepChains = inefficiencies.some(i => i.type === 'LOOP_INEFFICIENCY')
    const hasExpensiveOps = inefficiencies.some(i => i.type === 'EXPENSIVE_STORAGE')

    if (hasFailedCalls) {
      recommendations.push('Consider adding pre-checks to avoid failed internal calls that waste gas')
    }

    if (hasRedundantCalls) {
      recommendations.push('Consider batching multiple calls to the same contract using multicall patterns')
    }

    if (hasDeepChains) {
      recommendations.push('Review deep call chains - consider simplifying contract interactions')
    }

    if (hasExpensiveOps) {
      recommendations.push('Some operations are gas-intensive - consider caching or lazy evaluation')
    }

    // Check overall efficiency
    const expensiveCalls = breakdown.filter(b => b.isExpensive)
    if (expensiveCalls.length > 3) {
      recommendations.push(`${expensiveCalls.length} expensive operations detected - consider gas optimization strategies`)
    }

    // Add general tips if no specific issues
    if (recommendations.length === 0) {
      recommendations.push('Gas usage appears efficient - no major optimizations needed')
    }

    return recommendations
  }

  /**
   * Get top gas consumers
   */
  getTopConsumers(breakdown: GasBreakdown[], limit: number = 5): GasBreakdown[] {
    return [...breakdown]
      .sort((a, b) => b.gasUsed - a.gasUsed)
      .slice(0, limit)
  }

  /**
   * Calculate gas by depth level
   */
  getGasByDepth(breakdown: GasBreakdown[]): Record<number, { count: number; gasUsed: number }> {
    const byDepth: Record<number, { count: number; gasUsed: number }> = {}
    
    for (const item of breakdown) {
      if (!byDepth[item.depth]) {
        byDepth[item.depth] = { count: 0, gasUsed: 0 }
      }
      byDepth[item.depth].count++
      byDepth[item.depth].gasUsed += item.gasUsed
    }
    
    return byDepth
  }

  /**
   * Format gas with commas for readability
   */
  formatGas(gas: number): string {
    return gas.toLocaleString()
  }

  /**
   * Shorten address for display
   */
  private shortenAddress(address: string): string {
    if (!address || address.length < 10) return address || 'Unknown'
    return `${address.slice(0, 6)}...${address.slice(-4)}`
  }
}

export const createGasAttributionEngine = (rpcService: EthereumRpcService) => new GasAttributionEngine(rpcService)
