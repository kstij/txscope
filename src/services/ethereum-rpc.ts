/**
 * TxScope - Ethereum RPC Service
 * Handles all blockchain RPC calls for transaction analysis
 */

import { RawTrace, TransactionReceipt, TransactionResponse } from '../types/transaction'

// Common function signatures for decoding
export const KNOWN_FUNCTION_SIGNATURES: Record<string, string> = {
  // ERC20
  '0xa9059cbb': 'transfer(address,uint256)',
  '0x23b872dd': 'transferFrom(address,address,uint256)',
  '0x095ea7b3': 'approve(address,uint256)',
  '0x70a08231': 'balanceOf(address)',
  '0xdd62ed3e': 'allowance(address,address)',
  '0x18160ddd': 'totalSupply()',
  
  // ERC721
  '0x42842e0e': 'safeTransferFrom(address,address,uint256)',
  '0xb88d4fde': 'safeTransferFrom(address,address,uint256,bytes)',
  '0xa22cb465': 'setApprovalForAll(address,bool)',
  '0x081812fc': 'getApproved(uint256)',
  '0xe985e9c5': 'isApprovedForAll(address,address)',
  '0x6352211e': 'ownerOf(uint256)',
  
  // Uniswap V2
  '0x38ed1739': 'swapExactTokensForTokens(uint256,uint256,address[],address,uint256)',
  '0x8803dbee': 'swapTokensForExactTokens(uint256,uint256,address[],address,uint256)',
  '0x7ff36ab5': 'swapExactETHForTokens(uint256,address[],address,uint256)',
  '0x4a25d94a': 'swapTokensForExactETH(uint256,uint256,address[],address,uint256)',
  '0x18cbafe5': 'swapExactTokensForETH(uint256,uint256,address[],address,uint256)',
  '0xfb3bdb41': 'swapETHForExactTokens(uint256,address[],address,uint256)',
  '0xe8e33700': 'addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)',
  '0xf305d719': 'addLiquidityETH(address,uint256,uint256,uint256,address,uint256)',
  
  // Uniswap V3
  '0xc04b8d59': 'exactInput((bytes,address,uint256,uint256,uint256))',
  '0xf28c0498': 'exactOutput((bytes,address,uint256,uint256,uint256))',
  '0x414bf389': 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160))',
  '0xdb3e2198': 'exactOutputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160))',
  
  // Multicall
  '0xac9650d8': 'multicall(bytes[])',
  '0x5ae401dc': 'multicall(uint256,bytes[])',
  
  // WETH
  '0xd0e30db0': 'deposit()',
  '0x2e1a7d4d': 'withdraw(uint256)',
  
  // Common
  '0x': 'ETH Transfer (no data)',
}

// Common event signatures
export const KNOWN_EVENT_SIGNATURES: Record<string, string> = {
  // ERC20
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef': 'Transfer(address,address,uint256)',
  '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925': 'Approval(address,address,uint256)',
  
  // Uniswap V2
  '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822': 'Swap(address,uint256,uint256,uint256,uint256,address)',
  '0x4c209b5fc8ad50758f13e2e1088ba56a560dff690a1c6fef26394f4c03821c4f': 'Mint(address,uint256,uint256)',
  '0xdccd412f0b1252819cb1fd330b93224ca42612892bb3f4f789976e6d81936496': 'Burn(address,uint256,uint256,address)',
  '0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1': 'Sync(uint112,uint112)',
  
  // Uniswap V3
  '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67': 'Swap(address,address,int256,int256,uint160,uint128,int24)',
}

// Known contract names (can be expanded via API lookups)
export const KNOWN_CONTRACTS: Record<string, { name: string; protocol?: string }> = {
  // Uniswap
  '0x7a250d5630b4cf539739df2c5dacb4c659f2488d': { name: 'Uniswap V2: Router 02', protocol: 'Uniswap' },
  '0xe592427a0aece92de3edee1f18e0157c05861564': { name: 'Uniswap V3: Router', protocol: 'Uniswap' },
  '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': { name: 'Uniswap V3: Router 2', protocol: 'Uniswap' },
  '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad': { name: 'Uniswap Universal Router', protocol: 'Uniswap' },
  
  // WETH
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': { name: 'WETH', protocol: 'Wrapped Ether' },
  
  // Common tokens
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': { name: 'USDC', protocol: 'Circle' },
  '0xdac17f958d2ee523a2206206994597c13d831ec7': { name: 'USDT', protocol: 'Tether' },
  '0x6b175474e89094c44da98b954eedeac495271d0f': { name: 'DAI', protocol: 'MakerDAO' },
  
  // Aave
  '0x7d2768de32b0b80b7a3454c06bdac94a69ddc7a9': { name: 'Aave V2: Lending Pool', protocol: 'Aave' },
  '0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2': { name: 'Aave V3: Pool', protocol: 'Aave' },
  
  // Compound
  '0x3d9819210a31b4961b30ef54be2aed79b9c9cd3b': { name: 'Compound: Comptroller', protocol: 'Compound' },
  
  // OpenSea
  '0x00000000006c3852cbef3e08e8df289169ede581': { name: 'Seaport 1.1', protocol: 'OpenSea' },
  '0x00000000000001ad428e4906ae43d8f9852d0dd6': { name: 'Seaport 1.5', protocol: 'OpenSea' },
}

// RPC endpoints by chain
const RPC_ENDPOINTS: Record<string, string> = {
  ethereum: process.env.ETHEREUM_RPC_URL || 'https://eth.llamarpc.com',
  polygon: process.env.POLYGON_RPC_URL || 'https://polygon.llamarpc.com',
  arbitrum: process.env.ARBITRUM_RPC_URL || 'https://arbitrum.llamarpc.com',
  optimism: process.env.OPTIMISM_RPC_URL || 'https://optimism.llamarpc.com',
  base: process.env.BASE_RPC_URL || 'https://base.llamarpc.com',
}

export class EthereumRpcService {
  private chain: string
  private rpcUrl: string

  constructor(chain: string = 'ethereum') {
    this.chain = chain
    this.rpcUrl = RPC_ENDPOINTS[chain] || RPC_ENDPOINTS.ethereum
  }

  private async rpcCall<T>(method: string, params: unknown[]): Promise<T> {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 30000) // 30s timeout

    try {
      const response = await fetch(this.rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method,
          params,
        }),
        signal: controller.signal,
      })

      const data = await response.json()
      
      if (data.error) {
        throw new Error(`RPC Error: ${data.error.message || JSON.stringify(data.error)}`)
      }

      return data.result
    } finally {
      clearTimeout(timeoutId)
    }
  }

  /**
   * Get transaction details
   */
  async getTransaction(hash: string): Promise<TransactionResponse | null> {
    return this.rpcCall<TransactionResponse | null>('eth_getTransactionByHash', [hash])
  }

  /**
   * Get transaction receipt
   */
  async getTransactionReceipt(hash: string): Promise<TransactionReceipt | null> {
    return this.rpcCall<TransactionReceipt | null>('eth_getTransactionReceipt', [hash])
  }

  /**
   * Get block timestamp
   */
  async getBlockTimestamp(blockNumber: number): Promise<number> {
    const block = await this.rpcCall<{ timestamp: string }>('eth_getBlockByNumber', [
      '0x' + blockNumber.toString(16),
      false,
    ])
    return parseInt(block.timestamp, 16)
  }

  /**
   * Get full transaction trace using debug_traceTransaction
   */
  async getTransactionTrace(hash: string): Promise<RawTrace> {
    try {
      // Try callTracer first (more structured)
      const trace = await this.rpcCall<RawTrace>('debug_traceTransaction', [
        hash,
        { tracer: 'callTracer', tracerConfig: { withLog: true } },
      ])
      return trace
    } catch (error) {
      // Fallback to prestateTracer or basic trace
      console.warn('callTracer not available, trying alternative...')
      
      try {
        const trace = await this.rpcCall<RawTrace>('debug_traceTransaction', [hash, {}])
        return trace
      } catch (fallbackError) {
        throw new Error(`Failed to get transaction trace: ${(error as Error).message}`)
      }
    }
  }

  /**
   * Decode function signature from input data
   */
  decodeFunctionSignature(input: string): { selector: string; name?: string } {
    if (!input || input === '0x' || input.length < 10) {
      return { selector: '0x', name: 'ETH Transfer' }
    }

    const selector = input.slice(0, 10).toLowerCase()
    const known = KNOWN_FUNCTION_SIGNATURES[selector]

    return {
      selector,
      name: known ? known.split('(')[0] : undefined,
    }
  }

  /**
   * Decode event signature from topics
   */
  decodeEventSignature(topics: string[]): { signature: string; name?: string } {
    if (!topics || topics.length === 0) {
      return { signature: '' }
    }

    const eventSig = topics[0].toLowerCase()
    const known = KNOWN_EVENT_SIGNATURES[eventSig]

    return {
      signature: eventSig,
      name: known ? known.split('(')[0] : undefined,
    }
  }

  /**
   * Get contract name if known
   */
  getContractName(address: string): { name: string; protocol?: string } | undefined {
    return KNOWN_CONTRACTS[address.toLowerCase()]
  }

  /**
   * Parse hex value to decimal string (for ETH amounts)
   */
  parseValue(hexValue: string): string {
    if (!hexValue || hexValue === '0x0' || hexValue === '0x') {
      return '0'
    }
    try {
      const wei = BigInt(hexValue)
      const eth = Number(wei) / 1e18
      return eth.toFixed(6)
    } catch {
      return '0'
    }
  }

  /**
   * Parse hex to number
   */
  hexToNumber(hex: string): number {
    if (!hex || hex === '0x') return 0
    return parseInt(hex, 16)
  }
}

// Export singleton for convenience
export const createRpcService = (chain: string = 'ethereum') => new EthereumRpcService(chain)
