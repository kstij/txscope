/**
 * TxScope - Call Graph Builder Service
 * Transforms raw traces into structured call graphs
 */

import { CallFrame, RawTrace, TransactionLog, DecodedParam } from '../types/transaction'
import { EthereumRpcService, KNOWN_FUNCTION_SIGNATURES, KNOWN_EVENT_SIGNATURES } from './ethereum-rpc'

export class CallGraphBuilder {
  private rpcService: EthereumRpcService
  private callIdCounter: number = 0

  constructor(rpcService: EthereumRpcService) {
    this.rpcService = rpcService
  }

  /**
   * Build a structured call graph from raw trace
   */
  buildCallGraph(rawTrace: RawTrace, depth: number = 0): CallFrame {
    const callId = `call_${this.callIdCounter++}`
    
    // Decode function signature
    const { selector, name: functionName } = this.rpcService.decodeFunctionSignature(rawTrace.input)
    const signature = KNOWN_FUNCTION_SIGNATURES[selector]
    
    // Get contract info
    const contractInfo = this.rpcService.getContractName(rawTrace.to || '')

    const frame: CallFrame = {
      id: callId,
      type: this.normalizeCallType(rawTrace.type),
      from: rawTrace.from?.toLowerCase() || '',
      to: rawTrace.to?.toLowerCase() || '',
      value: rawTrace.value || '0x0',
      gas: rawTrace.gas || '0x0',
      gasUsed: rawTrace.gasUsed || '0x0',
      input: rawTrace.input || '0x',
      output: rawTrace.output || '0x',
      error: rawTrace.error,
      depth,
      functionName: functionName || contractInfo?.name,
      functionSignature: signature,
      calls: [],
    }

    // Parse revert reason if there's an error
    if (rawTrace.error) {
      frame.revertReason = this.parseRevertReason(rawTrace.output || rawTrace.error)
    }

    // Decode input parameters
    if (signature && rawTrace.input.length > 10) {
      frame.decodedInput = this.decodeParams(rawTrace.input, signature)
    }

    // Process logs if available in trace
    if (rawTrace.logs && rawTrace.logs.length > 0) {
      frame.logs = this.processLogs(rawTrace.logs.map((log, index) => ({
        ...log,
        logIndex: index // Temporary index, will be replaced by actual log index if available
      })))
    }

    // Recursively process nested calls
    if (rawTrace.calls && rawTrace.calls.length > 0) {
      frame.calls = rawTrace.calls.map(call => this.buildCallGraph(call, depth + 1))
    }

    return frame
  }

  /**
   * Normalize call type string
   */
  private normalizeCallType(type: string): CallFrame['type'] {
    const normalized = type?.toUpperCase() || 'CALL'
    const validTypes = ['CALL', 'STATICCALL', 'DELEGATECALL', 'CREATE', 'CREATE2', 'SELFDESTRUCT']
    return validTypes.includes(normalized) ? normalized as CallFrame['type'] : 'CALL'
  }

  /**
   * Parse revert reason from output or error message
   */
  private parseRevertReason(data: string): string {
    if (!data || data === '0x') return 'Unknown error'
    
    // Check for Error(string) selector: 0x08c379a0
    if (data.startsWith('0x08c379a0') && data.length > 138) {
      try {
        // Skip selector (4 bytes) + offset (32 bytes) + length (32 bytes)
        const lengthHex = data.slice(74, 138)
        const length = parseInt(lengthHex, 16) * 2
        const messageHex = data.slice(138, 138 + length)
        const message = Buffer.from(messageHex, 'hex').toString('utf8').replace(/\0/g, '')
        return message || 'Revert'
      } catch {
        return 'Revert with message'
      }
    }
    
    // Check for Panic(uint256) selector: 0x4e487b71
    if (data.startsWith('0x4e487b71')) {
      const panicCodes: Record<string, string> = {
        '0x00': 'Generic panic',
        '0x01': 'Assertion failed',
        '0x11': 'Arithmetic overflow/underflow',
        '0x12': 'Division by zero',
        '0x21': 'Invalid enum value',
        '0x22': 'Incorrect storage byte array encoding',
        '0x31': 'pop() on empty array',
        '0x32': 'Array index out of bounds',
        '0x41': 'Too much memory allocated',
        '0x51': 'Called zero-initialized function pointer',
      }
      const code = '0x' + data.slice(data.length - 2)
      return panicCodes[code] || `Panic code: ${code}`
    }
    
    // Custom error or unknown
    if (data.length >= 10) {
      return `Custom error: ${data.slice(0, 10)}`
    }
    
    return data
  }

  /**
   * Attempt to decode parameters (basic implementation)
   */
  private decodeParams(input: string, signature: string): DecodedParam[] {
    // Extract parameter types from signature
    const match = signature.match(/\(([^)]*)\)/)
    if (!match) return []

    const paramTypes = match[1].split(',').map(t => t.trim()).filter(t => t)
    const data = input.slice(10) // Remove function selector
    const params: DecodedParam[] = []

    let offset = 0
    for (let i = 0; i < paramTypes.length && offset < data.length; i++) {
      const type = paramTypes[i]
      const paramName = this.getParamName(signature, i)
      
      if (type === 'address') {
        const value = '0x' + data.slice(offset + 24, offset + 64)
        params.push({ name: paramName, type, value })
        offset += 64
      } else if (type.startsWith('uint') || type.startsWith('int')) {
        const hexPart = data.slice(offset, offset + 64)
        const value = BigInt(hexPart ? '0x' + hexPart : '0').toString()
        params.push({ name: paramName, type, value })
        offset += 64
      } else if (type === 'bool') {
        const value = data.slice(offset + 63, offset + 64) === '1'
        params.push({ name: paramName, type, value })
        offset += 64
      } else if (type === 'bytes32') {
        const value = '0x' + data.slice(offset, offset + 64)
        params.push({ name: paramName, type, value })
        offset += 64
      } else {
        // For complex types (arrays, bytes, strings), just capture the offset
        params.push({ name: paramName, type, value: `[${type}]` })
        offset += 64
      }
    }

    return params
  }

  /**
   * Get parameter name from signature (basic extraction)
   */
  private getParamName(signature: string, index: number): string {
    // Try to extract parameter names if they exist in the signature
    const match = signature.match(/\(([^)]*)\)/)
    if (!match) return `param${index}`

    const params = match[1].split(',')
    if (params[index]) {
      const parts = params[index].trim().split(' ')
      if (parts.length > 1) {
        return parts[parts.length - 1]
      }
    }
    
    return `param${index}`
  }

  /**
   * Process transaction logs and decode them
   */
  processLogs(logs: Array<{ address: string; topics: string[]; data: string; logIndex: number }>): TransactionLog[] {
    return logs.map(log => {
      const { signature, name } = this.rpcService.decodeEventSignature(log.topics)
      const fullSig = KNOWN_EVENT_SIGNATURES[signature]
      
      const processed: TransactionLog = {
        address: log.address.toLowerCase(),
        topics: log.topics,
        data: log.data,
        logIndex: log.logIndex,
        eventName: name,
        eventSignature: fullSig,
      }

      // Decode Transfer events
      if (name === 'Transfer' && log.topics.length >= 3) {
        processed.decodedParams = [
          { name: 'from', type: 'address', value: '0x' + log.topics[1].slice(26) },
          { name: 'to', type: 'address', value: '0x' + log.topics[2].slice(26) },
          { name: 'value', type: 'uint256', value: BigInt((log.data === '0x' || !log.data) ? '0' : log.data).toString() },
        ]
      }

      // Decode Approval events
      if (name === 'Approval' && log.topics.length >= 3) {
        processed.decodedParams = [
          { name: 'owner', type: 'address', value: '0x' + log.topics[1].slice(26) },
          { name: 'spender', type: 'address', value: '0x' + log.topics[2].slice(26) },
          { name: 'value', type: 'uint256', value: BigInt((log.data === '0x' || !log.data) ? '0' : log.data).toString() },
        ]
      }

      // Decode Swap events (Uniswap V2)
      if (name === 'Swap' && log.topics.length >= 3 && log.data.length >= 258) {
        const data = log.data.slice(2)
        processed.decodedParams = [
          { name: 'sender', type: 'address', value: '0x' + log.topics[1].slice(26) },
          { name: 'amount0In', type: 'uint256', value: BigInt('0x' + data.slice(0, 64)).toString() },
          { name: 'amount1In', type: 'uint256', value: BigInt('0x' + data.slice(64, 128)).toString() },
          { name: 'amount0Out', type: 'uint256', value: BigInt('0x' + data.slice(128, 192)).toString() },
          { name: 'amount1Out', type: 'uint256', value: BigInt('0x' + data.slice(192, 256)).toString() },
          { name: 'to', type: 'address', value: '0x' + log.topics[2].slice(26) },
        ]
      }

      return processed
    })
  }

  /**
   * Flatten call graph to array for iteration
   */
  flattenCallGraph(frame: CallFrame): CallFrame[] {
    const result: CallFrame[] = [frame]
    if (frame.calls) {
      for (const child of frame.calls) {
        result.push(...this.flattenCallGraph(child))
      }
    }
    return result
  }

  /**
   * Calculate total gas used from call graph
   */
  calculateTotalGas(frame: CallFrame): number {
    let total = this.rpcService.hexToNumber(frame.gasUsed)
    if (frame.calls) {
      for (const child of frame.calls) {
        total += this.calculateTotalGas(child)
      }
    }
    return total
  }

  /**
   * Find failed calls in the graph
   */
  findFailedCalls(frame: CallFrame): CallFrame[] {
    const failed: CallFrame[] = []
    if (frame.error) {
      failed.push(frame)
    }
    if (frame.calls) {
      for (const child of frame.calls) {
        failed.push(...this.findFailedCalls(child))
      }
    }
    return failed
  }

  /**
   * Get maximum call depth
   */
  getMaxDepth(frame: CallFrame): number {
    if (!frame.calls || frame.calls.length === 0) {
      return frame.depth
    }
    return Math.max(...frame.calls.map(c => this.getMaxDepth(c)))
  }
}

export const createCallGraphBuilder = (rpcService: EthereumRpcService) => new CallGraphBuilder(rpcService)
