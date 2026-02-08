import { z } from 'zod'

// ============================================
// Core Transaction Types
// ============================================

export const transactionHashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Invalid transaction hash')

export const chainSchema = z.enum(['ethereum', 'polygon', 'arbitrum', 'optimism', 'base'])

export const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid address')

// ============================================
// Call Types
// ============================================

export interface CallFrame {
  id: string
  type: 'CALL' | 'STATICCALL' | 'DELEGATECALL' | 'CREATE' | 'CREATE2' | 'SELFDESTRUCT'
  from: string
  to: string
  value: string
  gas: string
  gasUsed: string
  input: string
  output: string
  error?: string
  revertReason?: string
  depth: number
  calls?: CallFrame[]
  logs?: TransactionLog[]
  // Decoded info
  functionName?: string
  functionSignature?: string
  decodedInput?: DecodedParam[]
  decodedOutput?: DecodedParam[]
}

export interface DecodedParam {
  name: string
  type: string
  value: string | number | boolean | string[]
}

// ============================================
// Event/Log Types
// ============================================

export interface TransactionLog {
  address: string
  topics: string[]
  data: string
  logIndex: number
  // Decoded info
  eventName?: string
  eventSignature?: string
  decodedParams?: DecodedParam[]
}

// ============================================
// State Change Types
// ============================================

export type StateChangeType = 
  | 'ETH_TRANSFER'
  | 'TOKEN_TRANSFER'
  | 'TOKEN_APPROVAL'
  | 'NFT_TRANSFER'
  | 'NFT_APPROVAL'
  | 'STORAGE_WRITE'
  | 'CONTRACT_CREATION'
  | 'CONTRACT_DESTRUCTION'

export interface StateChange {
  id: string
  type: StateChangeType
  callId: string  // Links to the call that caused this change
  address: string
  // For transfers
  from?: string
  to?: string
  amount?: string
  tokenAddress?: string
  tokenSymbol?: string
  tokenDecimals?: number
  tokenId?: string  // For NFTs
  // For storage writes
  slot?: string
  previousValue?: string
  newValue?: string
  // Human readable
  description: string
}

// ============================================
// Gas Analysis Types
// ============================================

export interface GasBreakdown {
  callId: string
  functionName?: string
  contractAddress: string
  gasUsed: number
  gasPercentage: number
  depth: number
  isExpensive: boolean
  inefficiencyReason?: string
}

export interface GasAnalysis {
  totalGasUsed: number
  totalGasLimit: number
  gasEfficiency: number  // percentage
  breakdown: GasBreakdown[]
  inefficiencies: GasInefficiency[]
  recommendations: string[]
}

export interface GasInefficiency {
  type: 'REDUNDANT_CALL' | 'EXPENSIVE_STORAGE' | 'LOOP_INEFFICIENCY' | 'FAILED_SUBCALL'
  description: string
  gasWasted: number
  callId: string
}

// ============================================
// Transaction Analysis Result
// ============================================

export interface TransactionInfo {
  hash: string
  blockNumber: number
  blockHash: string
  timestamp: number
  from: string
  to: string | null
  value: string
  gasPrice: string
  gasLimit: number
  gasUsed: number
  nonce: number
  status: 'success' | 'failed' | 'pending'
  type: number  // EIP-2718 transaction type
}

export interface TransactionIntent {
  category: 'swap' | 'transfer' | 'mint' | 'stake' | 'unstake' | 'approve' | 'bridge' | 'governance' | 'nft' | 'contract_interaction' | 'unknown'
  protocol?: string
  action: string
  summary: string
}

export interface FailureAnalysis {
  failedAtCall: string
  revertReason?: string
  decodedError?: string
  rootCause: string
  suggestion: string
}

export interface TransactionAnalysis {
  // Basic info
  transaction: TransactionInfo
  chain: string
  
  // Execution analysis
  callGraph: CallFrame
  logs: TransactionLog[]
  stateChanges: StateChange[]
  
  // AI-powered insights
  intent: TransactionIntent
  gasAnalysis: GasAnalysis
  failure?: FailureAnalysis
  
  // Human-readable explanation
  explanation: {
    summary: string
    stepByStep: ReplayStep[]
    technicalDetails: string
    forBeginners: string
  }
  
  // Metadata
  analyzedAt: number
  analysisVersion: string
}

export interface ReplayStep {
  stepNumber: number
  callId: string
  title: string
  description: string
  type: 'call' | 'event' | 'state_change' | 'error'
  gasUsed: number
  success: boolean
  details: Record<string, unknown>
}

// ============================================
// API Request/Response Schemas
// ============================================

export const analyzeRequestSchema = z.object({
  transactionHash: transactionHashSchema,
  chain: chainSchema.default('ethereum'),
  blockNumber: z.number().optional(),
})

export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>

export const analysisStatusSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'fetching_trace', 'building_graph', 'analyzing_state', 'generating_explanation', 'completed', 'failed']),
  progress: z.number().min(0).max(100),
  message: z.string(),
  result: z.any().optional(),
  error: z.string().optional(),
})

export type AnalysisStatus = z.infer<typeof analysisStatusSchema>

// ============================================
// RPC Response Types
// ============================================

export interface RawTrace {
  type: string
  from: string
  to: string
  value?: string
  gas: string
  gasUsed: string
  input: string
  output?: string
  error?: string
  calls?: RawTrace[]
  logs?: Array<{
    address: string
    topics: string[]
    data: string
  }>
}

export interface TransactionReceipt {
  transactionHash: string
  transactionIndex: number
  blockHash: string
  blockNumber: number
  from: string
  to: string | null
  cumulativeGasUsed: string
  gasUsed: string
  contractAddress: string | null
  logs: Array<{
    address: string
    topics: string[]
    data: string
    logIndex: number
    blockNumber: number
    transactionIndex: number
  }>
  status: '0x1' | '0x0'
  effectiveGasPrice: string
  type: string
}

export interface TransactionResponse {
  hash: string
  nonce: number
  blockHash: string
  blockNumber: number
  transactionIndex: number
  from: string
  to: string | null
  value: string
  gasPrice: string
  gas: string
  input: string
  type: number
}
