/**
 * TxScope - State Change Analyzer Service
 * Detects and categorizes state changes from transaction execution
 */

import { StateChange, StateChangeType, CallFrame, TransactionLog } from '../types/transaction'
import { EthereumRpcService, KNOWN_CONTRACTS } from './ethereum-rpc'

// Token info cache
interface TokenInfo {
  symbol: string
  decimals: number
  name: string
}

export class StateChangeAnalyzer {
  private rpcService: EthereumRpcService
  private stateChangeCounter: number = 0
  private tokenCache: Map<string, TokenInfo> = new Map()

  constructor(rpcService: EthereumRpcService) {
    this.rpcService = rpcService
    this.initializeKnownTokens()
  }

  private initializeKnownTokens() {
    // Pre-populate with known tokens
    this.tokenCache.set('0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', { symbol: 'WETH', decimals: 18, name: 'Wrapped Ether' })
    this.tokenCache.set('0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', { symbol: 'USDC', decimals: 6, name: 'USD Coin' })
    this.tokenCache.set('0xdac17f958d2ee523a2206206994597c13d831ec7', { symbol: 'USDT', decimals: 6, name: 'Tether USD' })
    this.tokenCache.set('0x6b175474e89094c44da98b954eedeac495271d0f', { symbol: 'DAI', decimals: 18, name: 'Dai Stablecoin' })
    this.tokenCache.set('0x2260fac5e5542a773aa44fbcfedf7c193bc2c599', { symbol: 'WBTC', decimals: 8, name: 'Wrapped BTC' })
    this.tokenCache.set('0x514910771af9ca656af840dff83e8264ecf986ca', { symbol: 'LINK', decimals: 18, name: 'Chainlink' })
    this.tokenCache.set('0x1f9840a85d5af5bf1d1762f925bdaddc4201f984', { symbol: 'UNI', decimals: 18, name: 'Uniswap' })
    this.tokenCache.set('0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9', { symbol: 'AAVE', decimals: 18, name: 'Aave Token' })
  }

  /**
   * Analyze state changes from call graph and logs
   */
  analyzeStateChanges(callGraph: CallFrame, logs: TransactionLog[]): StateChange[] {
    const changes: StateChange[] = []

    // Analyze ETH transfers from call graph
    changes.push(...this.analyzeEthTransfers(callGraph))

    // Analyze token events from logs
    changes.push(...this.analyzeTokenTransfers(logs))
    changes.push(...this.analyzeTokenApprovals(logs))

    // Analyze contract creations
    changes.push(...this.analyzeContractCreations(callGraph))

    // Sort by call order (approximate)
    return changes.sort((a, b) => parseInt(a.id.split('_')[1]) - parseInt(b.id.split('_')[1]))
  }

  /**
   * Analyze ETH transfers from call frames
   */
  private analyzeEthTransfers(frame: CallFrame, parentCallId?: string): StateChange[] {
    const changes: StateChange[] = []
    
    const value = BigInt((frame.value === '0x' || !frame.value) ? '0' : frame.value)
    if (value > 0n) {
      const ethAmount = this.formatEth(value)
      changes.push({
        id: `state_${this.stateChangeCounter++}`,
        type: 'ETH_TRANSFER',
        callId: frame.id,
        address: frame.from,
        from: frame.from,
        to: frame.to,
        amount: ethAmount,
        description: `Transferred ${ethAmount} ETH from ${this.shortenAddress(frame.from)} to ${this.shortenAddress(frame.to)}`,
      })
    }

    // Recursively analyze nested calls
    if (frame.calls) {
      for (const child of frame.calls) {
        changes.push(...this.analyzeEthTransfers(child, frame.id))
      }
    }

    return changes
  }

  /**
   * Analyze token transfers from logs
   */
  private analyzeTokenTransfers(logs: TransactionLog[]): StateChange[] {
    const changes: StateChange[] = []
    
    // ERC20/ERC721 Transfer signature
    const transferSig = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
    
    for (const log of logs) {
      if (log.topics[0]?.toLowerCase() !== transferSig) continue
      if (log.topics.length < 3) continue

      const from = '0x' + log.topics[1].slice(26).toLowerCase()
      const to = '0x' + log.topics[2].slice(26).toLowerCase()
      const tokenAddress = log.address.toLowerCase()
      
      // Determine if it's ERC20 or ERC721
      const isERC721 = log.topics.length === 4 // ERC721 has tokenId as indexed topic
      
      if (isERC721) {
        // ERC721 transfer
        const topic3 = log.topics[3]
        const tokenId = BigInt((topic3 === '0x' || !topic3) ? '0' : topic3).toString()
        changes.push({
          id: `state_${this.stateChangeCounter++}`,
          type: 'NFT_TRANSFER',
          callId: `log_${log.logIndex}`,
          address: tokenAddress,
          from,
          to,
          tokenAddress,
          tokenId,
          description: `Transferred NFT #${tokenId} from ${this.shortenAddress(from)} to ${this.shortenAddress(to)}`,
        })
      } else {
        // ERC20 transfer
        const amount = BigInt((log.data === '0x' || !log.data) ? '0' : log.data)
        const tokenInfo = this.getTokenInfo(tokenAddress)
        const formattedAmount = this.formatTokenAmount(amount, tokenInfo?.decimals || 18)
        
        changes.push({
          id: `state_${this.stateChangeCounter++}`,
          type: 'TOKEN_TRANSFER',
          callId: `log_${log.logIndex}`,
          address: tokenAddress,
          from,
          to,
          amount: formattedAmount,
          tokenAddress,
          tokenSymbol: tokenInfo?.symbol,
          tokenDecimals: tokenInfo?.decimals,
          description: `Transferred ${formattedAmount} ${tokenInfo?.symbol || 'tokens'} from ${this.shortenAddress(from)} to ${this.shortenAddress(to)}`,
        })
      }
    }

    return changes
  }

  /**
   * Analyze token approvals from logs
   */
  private analyzeTokenApprovals(logs: TransactionLog[]): StateChange[] {
    const changes: StateChange[] = []
    
    // Approval signature
    const approvalSig = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925'
    
    for (const log of logs) {
      if (log.topics[0]?.toLowerCase() !== approvalSig) continue
      if (log.topics.length < 3) continue

      const owner = '0x' + log.topics[1].slice(26).toLowerCase()
      const spender = '0x' + log.topics[2].slice(26).toLowerCase()
      const tokenAddress = log.address.toLowerCase()
      
      // Check if it's ERC721 ApprovalForAll or regular Approval
      const isApprovalForAll = log.topics.length === 4
      
      if (isApprovalForAll) {
        const topic3 = log.topics[3]
        const tokenId = BigInt((topic3 === '0x' || !topic3) ? '0' : topic3).toString()
        changes.push({
          id: `state_${this.stateChangeCounter++}`,
          type: 'NFT_APPROVAL',
          callId: `log_${log.logIndex}`,
          address: tokenAddress,
          from: owner,
          to: spender,
          tokenAddress,
          tokenId,
          description: `Approved ${this.getContractName(spender)} to transfer NFT #${tokenId}`,
        })
      } else {
        const amount = BigInt((log.data === '0x' || !log.data) ? '0' : log.data)
        const tokenInfo = this.getTokenInfo(tokenAddress)
        const isUnlimited = amount >= BigInt('0xffffffffffffffffffffffffffffffff')
        const formattedAmount = isUnlimited ? 'unlimited' : this.formatTokenAmount(amount, tokenInfo?.decimals || 18)
        
        changes.push({
          id: `state_${this.stateChangeCounter++}`,
          type: 'TOKEN_APPROVAL',
          callId: `log_${log.logIndex}`,
          address: tokenAddress,
          from: owner,
          to: spender,
          amount: formattedAmount,
          tokenAddress,
          tokenSymbol: tokenInfo?.symbol,
          tokenDecimals: tokenInfo?.decimals,
          description: `Approved ${this.getContractName(spender)} to spend ${formattedAmount} ${tokenInfo?.symbol || 'tokens'}`,
        })
      }
    }

    return changes
  }

  /**
   * Analyze contract creations from call graph
   */
  private analyzeContractCreations(frame: CallFrame): StateChange[] {
    const changes: StateChange[] = []
    
    if (frame.type === 'CREATE' || frame.type === 'CREATE2') {
      changes.push({
        id: `state_${this.stateChangeCounter++}`,
        type: 'CONTRACT_CREATION',
        callId: frame.id,
        address: frame.to,
        from: frame.from,
        to: frame.to,
        description: `Created new contract at ${this.shortenAddress(frame.to)}`,
      })
    }

    if (frame.type === 'SELFDESTRUCT') {
      changes.push({
        id: `state_${this.stateChangeCounter++}`,
        type: 'CONTRACT_DESTRUCTION',
        callId: frame.id,
        address: frame.from,
        from: frame.from,
        to: frame.to,
        description: `Self-destructed contract ${this.shortenAddress(frame.from)}`,
      })
    }

    // Recursively analyze nested calls
    if (frame.calls) {
      for (const child of frame.calls) {
        changes.push(...this.analyzeContractCreations(child))
      }
    }

    return changes
  }

  /**
   * Get token info from cache
   */
  private getTokenInfo(address: string): TokenInfo | undefined {
    return this.tokenCache.get(address.toLowerCase())
  }

  /**
   * Get contract name from known contracts
   */
  private getContractName(address: string): string {
    const known = KNOWN_CONTRACTS[address.toLowerCase()]
    return known?.name || this.shortenAddress(address)
  }

  /**
   * Format ETH amount from wei
   */
  private formatEth(wei: bigint): string {
    const eth = Number(wei) / 1e18
    if (eth < 0.0001) return '<0.0001'
    if (eth < 1) return eth.toFixed(6)
    if (eth < 100) return eth.toFixed(4)
    return eth.toFixed(2)
  }

  /**
   * Format token amount based on decimals
   */
  private formatTokenAmount(amount: bigint, decimals: number = 18): string {
    const divisor = BigInt(10 ** decimals)
    const whole = amount / divisor
    const fraction = amount % divisor
    
    if (whole === 0n && fraction === 0n) return '0'
    
    const fractionStr = fraction.toString().padStart(decimals, '0')
    const significantFraction = fractionStr.slice(0, 4).replace(/0+$/, '')
    
    if (significantFraction) {
      return `${whole}.${significantFraction}`
    }
    return whole.toString()
  }

  /**
   * Shorten address for display
   */
  private shortenAddress(address: string): string {
    if (!address || address.length < 10) return address
    return `${address.slice(0, 6)}...${address.slice(-4)}`
  }

  /**
   * Get summary of state changes by type
   */
  getSummary(changes: StateChange[]): Record<StateChangeType, number> {
    const summary: Record<StateChangeType, number> = {
      ETH_TRANSFER: 0,
      TOKEN_TRANSFER: 0,
      TOKEN_APPROVAL: 0,
      NFT_TRANSFER: 0,
      NFT_APPROVAL: 0,
      STORAGE_WRITE: 0,
      CONTRACT_CREATION: 0,
      CONTRACT_DESTRUCTION: 0,
    }
    
    for (const change of changes) {
      summary[change.type]++
    }
    
    return summary
  }
}

export const createStateChangeAnalyzer = (rpcService: EthereumRpcService) => new StateChangeAnalyzer(rpcService)
