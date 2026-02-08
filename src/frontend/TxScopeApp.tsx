/**
 * TxScope - Main Frontend Application
 * React-based UI for transaction analysis
 */

import React, { useState, useEffect, useCallback } from 'react'

// Types
interface AnalysisStatus {
  id: string
  status: 'pending' | 'fetching_trace' | 'building_graph' | 'analyzing_state' | 'generating_explanation' | 'completed' | 'failed'
  progress: number
  message: string
  result?: TransactionAnalysis
  error?: string
}

interface TransactionAnalysis {
  transaction: {
    hash: string
    blockNumber: number
    timestamp: number
    from: string
    to: string | null
    value: string
    gasUsed: number
    gasLimit: number
    status: 'success' | 'failed'
  }
  chain: string
  callGraph: CallFrame
  logs: any[]
  stateChanges: StateChange[]
  intent: {
    category: string
    protocol?: string
    action: string
    summary: string
  }
  gasAnalysis: {
    totalGasUsed: number
    totalGasLimit: number
    gasEfficiency: number
    breakdown: any[]
    inefficiencies: any[]
    recommendations: string[]
  }
  failure?: {
    failedAtCall: string
    revertReason?: string
    rootCause: string
    suggestion: string
  }
  explanation: {
    summary: string
    stepByStep: ReplayStep[]
    technicalDetails: string
    forBeginners: string
  }
}

interface CallFrame {
  id: string
  type: string
  from: string
  to: string
  value: string
  gasUsed: string
  functionName?: string
  error?: string
  revertReason?: string
  depth: number
  calls?: CallFrame[]
  logs?: any[]
  decodedInput?: { name: string; type: string; value: any }[]
  decodedOutput?: { name: string; type: string; value: any }[]
}

interface StateChange {
  id: string
  type: string
  description: string
  from?: string
  to?: string
  amount?: string
  tokenSymbol?: string
}

interface ReplayStep {
  stepNumber: number
  callId: string
  title: string
  description: string
  type: string
  gasUsed: number
  success: boolean
}

// Styles
const styles = {
  container: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    maxWidth: '1400px',
    margin: '0 auto',
    padding: '20px',
    backgroundColor: '#0d1117',
    minHeight: '100vh',
    color: '#c9d1d9',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '30px',
    borderBottom: '1px solid #30363d',
    paddingBottom: '20px',
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  logoIcon: {
    fontSize: '32px',
  },
  title: {
    fontSize: '28px',
    fontWeight: 700,
    background: 'linear-gradient(90deg, #58a6ff, #a371f7)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    margin: 0,
  },
  subtitle: {
    fontSize: '14px',
    color: '#8b949e',
    margin: 0,
  },
  searchSection: {
    marginBottom: '30px',
  },
  inputGroup: {
    display: 'flex',
    gap: '12px',
    marginBottom: '12px',
  },
  input: {
    flex: 1,
    padding: '14px 18px',
    fontSize: '16px',
    backgroundColor: '#161b22',
    border: '1px solid #30363d',
    borderRadius: '8px',
    color: '#c9d1d9',
    outline: 'none',
    transition: 'all 0.2s ease',
  },
  select: {
    padding: '14px 18px',
    fontSize: '16px',
    backgroundColor: '#161b22',
    border: '1px solid #30363d',
    borderRadius: '8px',
    color: '#c9d1d9',
    outline: 'none',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  button: {
    padding: '14px 28px',
    fontSize: '16px',
    fontWeight: 600,
    backgroundColor: '#238636',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
  },
  buttonDisabled: {
    backgroundColor: '#21262d',
    color: '#484f58',
    cursor: 'not-allowed',
  },
  progressSection: {
    marginBottom: '30px',
    padding: '20px',
    backgroundColor: '#161b22',
    borderRadius: '12px',
    border: '1px solid #30363d',
  },
  progressBar: {
    height: '8px',
    backgroundColor: '#21262d',
    borderRadius: '4px',
    overflow: 'hidden',
    marginBottom: '12px',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#58a6ff',
    transition: 'width 0.3s ease',
  },
  progressText: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '14px',
    color: '#8b949e',
  },
  resultsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '20px',
    marginBottom: '30px',
  },
  card: {
    backgroundColor: '#161b22',
    borderRadius: '12px',
    border: '1px solid #30363d',
    padding: '20px',
    overflow: 'hidden',
    animation: 'fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
  },
  cardTitle: {
    fontSize: '18px',
    fontWeight: 600,
    marginBottom: '16px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  summaryCard: {
    gridColumn: '1 / -1',
  },
  statusSuccess: {
    color: '#3fb950',
  },
  statusFailed: {
    color: '#f85149',
  },
  callTree: {
    fontFamily: 'monospace',
    fontSize: '13px',
    lineHeight: '1.8',
    overflow: 'auto',
    maxHeight: '400px',
  },
  callItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '4px 0',
    borderLeft: '2px solid #30363d',
    paddingLeft: '12px',
    marginLeft: '0',
  },
  stateChange: {
    padding: '12px',
    backgroundColor: '#0d1117',
    borderRadius: '8px',
    marginBottom: '8px',
    fontSize: '14px',
  },
  gasBar: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '8px',
  },
  gasLabel: {
    minWidth: '120px',
    fontSize: '13px',
  },
  gasBarContainer: {
    flex: 1,
    height: '20px',
    backgroundColor: '#21262d',
    borderRadius: '4px',
    overflow: 'hidden',
  },
  gasBarFill: {
    height: '100%',
    borderRadius: '4px',
    transition: 'width 0.3s',
  },
  replayStep: {
    display: 'flex',
    gap: '16px',
    padding: '16px',
    backgroundColor: '#0d1117',
    borderRadius: '8px',
    marginBottom: '12px',
    animation: 'slideInRight 0.4s ease-out forwards',
    transition: 'transform 0.2s ease',
  },
  stepNumber: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    backgroundColor: '#21262d',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 600,
    fontSize: '14px',
    flexShrink: 0,
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontWeight: 600,
    marginBottom: '4px',
  },
  stepDescription: {
    fontSize: '14px',
    color: '#8b949e',
  },
  tabContainer: {
    display: 'flex',
    gap: '4px',
    marginBottom: '16px',
    borderBottom: '1px solid #30363d',
  },
  tab: {
    padding: '12px 20px',
    fontSize: '14px',
    fontWeight: 500,
    backgroundColor: 'transparent',
    color: '#8b949e',
    border: 'none',
    cursor: 'pointer',
    borderBottom: '2px solid transparent',
    marginBottom: '-1px',
  },
  tabActive: {
    color: '#c9d1d9',
    borderBottomColor: '#f78166',
  },
  badge: {
    display: 'inline-block',
    padding: '4px 10px',
    borderRadius: '12px',
    fontSize: '12px',
    fontWeight: 500,
    marginLeft: '8px',
  },
  exampleTxs: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap' as const,
    marginTop: '8px',
  },
  exampleBtn: {
    padding: '6px 12px',
    fontSize: '12px',
    backgroundColor: '#21262d',
    color: '#8b949e',
    border: '1px solid #30363d',
    borderRadius: '6px',
    cursor: 'pointer',
  },
}

// Example transactions for testing
const EXAMPLE_TXS = [
  { label: 'Uniswap Swap', hash: '0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060' },
  { label: 'USDC Transfer', hash: '0x2446f1fd773fbb9f080e674b60c6a033c7ed7427b8b9413cf28a2a4a6da9b56' },
  { label: 'Contract Create', hash: '0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060' },
]

// Main App Component
export const TxScopeApp: React.FC = () => {
  const [txHash, setTxHash] = useState('')
  const [chain, setChain] = useState('ethereum')
  const [analysisId, setAnalysisId] = useState<string | null>(null)
  const [status, setStatus] = useState<AnalysisStatus | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'summary' | 'calls' | 'state' | 'gas' | 'replay'>('summary')

  // Poll for status updates
  const pollStatus = useCallback(async (id: string) => {
    try {
      // Use relative path which works for both local (proxy) and production (if served from same domain)
      // Or configure a base URL environment variable
      const apiBase = '';
        
      const response = await fetch(`${apiBase}/api/analysis/${id}`)
      const data = await response.json()
      setStatus(data)

      if (data.status !== 'completed' && data.status !== 'failed') {
        setTimeout(() => pollStatus(id), 1000)
      } else {
        setIsLoading(false)
      }
    } catch (error) {
      console.error('Failed to fetch status:', error)
      setIsLoading(false)
    }
  }, [])

  // Start analysis
  const handleAnalyze = async () => {
    if (!txHash.match(/^0x[a-fA-F0-9]{64}$/)) {
      alert('Please enter a valid transaction hash (0x...)')
      return
    }

    setIsLoading(true)
    setStatus(null)
    setActiveTab('summary')

    try {
      const apiBase = '';

      const response = await fetch(`${apiBase}/api/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionHash: txHash, chain }),
      })

      const data = await response.json()
      
      if (response.ok) {
        setAnalysisId(data.id)
        pollStatus(data.id)
      } else {
        throw new Error(data.error || 'Failed to start analysis')
      }
    } catch (error) {
      console.error('Analysis failed:', error)
      setIsLoading(false)
      alert(error instanceof Error ? error.message : 'Analysis failed')
    }
  }

  // Render progress section
  const renderProgress = () => {
    if (!status || status.status === 'completed') return null

    return (
      <div style={styles.progressSection}>
        <div style={styles.progressBar}>
          <div style={{ ...styles.progressFill, width: `${status.progress}%` }} />
        </div>
        <div style={styles.progressText}>
          <span>{status.message}</span>
          <span>{status.progress}%</span>
        </div>
      </div>
    )
  }

  // Render call tree recursively
    const renderCallTree = (frame: CallFrame, depth = 0) => {
    const indent = depth * 20
    const isError = !!frame.error
    const statusIcon = isError ? '❌' : '✅'
    const hasInput = frame.decodedInput && frame.decodedInput.length > 0
    const hasLogs = frame.logs && frame.logs.length > 0

    return (
      <div key={frame.id}>
        <div style={{ ...styles.callItem, marginLeft: `${indent}px` }}>
          <span>{statusIcon}</span>
          <span style={{ color: '#58a6ff' }}>{frame.functionName || frame.type}</span>
          <span style={{ color: '#8b949e' }}>→ {shortenAddress(frame.to)}</span>
          {frame.error && <span style={{ color: '#f85149' }}>({frame.revertReason || frame.error})</span>}
        </div>

        {/* Internal Details: Inputs */}
        {hasInput && (
          <div style={{ marginLeft: `${indent + 24}px`, fontSize: '12px', color: '#8b949e', marginBottom: '4px' }}>
            <div style={{ fontWeight: 600, marginBottom: '2px' }}>Input:</div>
            {frame.decodedInput?.map((param, i) => (
              <div key={i} style={{ marginLeft: '8px', fontFamily: 'monospace' }}>
                {param.name}: <span style={{ color: '#a5d6ff' }}>{String(param.value)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Internal Details: Logs */}
        {hasLogs && (
          <div style={{ marginLeft: `${indent + 24}px`, fontSize: '12px', color: '#8b949e', marginBottom: '4px' }}>
            <div style={{ fontWeight: 600, marginBottom: '2px' }}>Events:</div>
            {frame.logs?.map((log, i) => (
              <div key={i} style={{ marginLeft: '8px', fontFamily: 'monospace', color: '#7ee787' }}>
                {log.eventName ? `⚡ ${log.eventName}` : `📝 Log #${log.logIndex}`}
              </div>
            ))}
          </div>
        )}

        {frame.calls?.map(child => renderCallTree(child, depth + 1))}
      </div>
    )
  }

  // Render results
  const renderResults = () => {
    if (!status?.result) return null

    const result = status.result

    return (
      <div>
        {/* Tabs */}
        <div style={styles.tabContainer}>
          {(['summary', 'calls', 'state', 'gas', 'replay'] as const).map(tab => (
            <button
              key={tab}
              style={{ ...styles.tab, ...(activeTab === tab ? styles.tabActive : {}) }}
              onClick={() => setActiveTab(tab)}
              className="tab-hover"
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'summary' && (
          <div style={{ ...styles.card, ...styles.summaryCard }}>
            <div style={styles.cardTitle}>
              {result.transaction.status === 'success' ? '✅' : '❌'}
              <span>Transaction {result.transaction.status === 'success' ? 'Successful' : 'Failed'}</span>
              <span style={styles.badge as any}>
                {result.intent.category.toUpperCase()}
              </span>
              {result.intent.protocol && (
                <span style={{ ...styles.badge, backgroundColor: '#1f6feb' } as any}>
                  {result.intent.protocol}
                </span>
              )}
            </div>

            <div style={{ fontSize: '16px', marginBottom: '20px', lineHeight: 1.6 }}>
              <strong>{result.intent.summary}</strong>
            </div>

            <div style={{ 
              padding: '16px', 
              backgroundColor: '#0d1117', 
              borderRadius: '8px',
              whiteSpace: 'pre-wrap',
              fontSize: '14px',
              lineHeight: 1.6,
            }}>
              {result.explanation.forBeginners}
            </div>

            {result.failure && (
              <div style={{ 
                marginTop: '16px',
                padding: '16px',
                backgroundColor: 'rgba(248, 81, 73, 0.1)',
                border: '1px solid rgba(248, 81, 73, 0.3)',
                borderRadius: '8px',
              }}>
                <div style={{ fontWeight: 600, color: '#f85149', marginBottom: '8px' }}>
                  ⚠️ Failure Analysis
                </div>
                <div style={{ marginBottom: '8px' }}>{result.failure.rootCause}</div>
                <div style={{ color: '#3fb950' }}>
                  💡 {result.failure.suggestion}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'calls' && (
          <div style={styles.card}>
            <div style={styles.cardTitle}>📊 Execution Call Graph</div>
            <div style={styles.callTree}>
              {renderCallTree(result.callGraph)}
            </div>
          </div>
        )}

        {activeTab === 'state' && (
          <div style={styles.card}>
            <div style={styles.cardTitle}>🔄 State Changes</div>
            {result.stateChanges.length === 0 ? (
              <div style={{ color: '#8b949e' }}>No state changes detected</div>
            ) : (
              result.stateChanges.map((change, i) => (
                <div key={i} style={styles.stateChange}>
                  <span style={{ marginRight: '8px' }}>
                    {change.type.includes('TRANSFER') ? '📤' : 
                     change.type.includes('APPROVAL') ? '🔐' : '📝'}
                  </span>
                  {change.description}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'gas' && (
          <div style={styles.card}>
            <div style={styles.cardTitle}>⛽ Gas Analysis</div>
            
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '24px', fontWeight: 600 }}>
                {result.gasAnalysis.totalGasUsed.toLocaleString()}
              </div>
              <div style={{ color: '#8b949e' }}>
                of {result.gasAnalysis.totalGasLimit.toLocaleString()} gas limit ({result.gasAnalysis.gasEfficiency}%)
              </div>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontWeight: 600, marginBottom: '12px' }}>Top Gas Consumers</div>
              {result.gasAnalysis.breakdown.slice(0, 5).map((item: any, i: number) => (
                <div key={i} style={styles.gasBar}>
                  <span style={styles.gasLabel}>{item.functionName || 'Unknown'}</span>
                  <div style={styles.gasBarContainer}>
                    <div style={{ 
                      ...styles.gasBarFill, 
                      width: `${item.gasPercentage}%`,
                      backgroundColor: item.isExpensive ? '#f85149' : '#3fb950',
                    }} />
                  </div>
                  <span style={{ minWidth: '60px', textAlign: 'right' }}>{item.gasPercentage}%</span>
                </div>
              ))}
            </div>

            {result.gasAnalysis.recommendations.length > 0 && (
              <div>
                <div style={{ fontWeight: 600, marginBottom: '12px' }}>💡 Recommendations</div>
                {result.gasAnalysis.recommendations.map((rec: string, i: number) => (
                  <div key={i} style={{ ...styles.stateChange, display: 'flex', gap: '8px' }}>
                    <span>•</span>
                    <span>{rec}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'replay' && (
          <div style={styles.card}>
            <div style={styles.cardTitle}>🎬 Step-by-Step Replay</div>
            {result.explanation.stepByStep.slice(0, 15).map((step, i) => (
              <div key={i} style={styles.replayStep}>
                <div style={{ 
                  ...styles.stepNumber,
                  backgroundColor: step.success ? '#238636' : '#da3633',
                }}>
                  {step.stepNumber}
                </div>
                <div style={styles.stepContent}>
                  <div style={styles.stepTitle}>{step.title}</div>
                  <div style={styles.stepDescription}>{step.description}</div>
                  {step.gasUsed > 0 && (
                    <div style={{ fontSize: '12px', color: '#8b949e', marginTop: '4px' }}>
                      ⛽ {step.gasUsed.toLocaleString()} gas
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={styles.container}>
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(-10px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes pulse {
          0% { box-shadow: 0 0 0 0 rgba(88, 166, 255, 0.4); }
          70% { box-shadow: 0 0 0 10px rgba(88, 166, 255, 0); }
          100% { box-shadow: 0 0 0 0 rgba(88, 166, 255, 0); }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        
        .hover-scale { transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .hover-scale:hover { transform: scale(1.02); }
        
        .btn-glow:hover { box-shadow: 0 0 15px rgba(88, 166, 255, 0.3); }
        
        .card-anim { animation: fadeInUp 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .list-item-anim { animation: slideInRight 0.3s ease-out forwards; }
        
        /* Custom Scrollbar */
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: #0d1117; }
        ::-webkit-scrollbar-thumb { background: #30363d; borderRadius: 4px; }
        ::-webkit-scrollbar-thumb:hover { background: #58a6ff; }
      `}</style>
      {/* Header */}
      <header style={styles.header}>
        <div style={styles.logo}>
          <span style={styles.logoIcon}>🔬</span>
          <div>
            <h1 style={styles.title}>TxScope</h1>
            <p style={styles.subtitle}>AI Transaction Execution Explainer</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '14px', color: '#8b949e' }}>Powered by</span>
          <span style={{ 
            padding: '6px 12px', 
            backgroundColor: '#21262d', 
            borderRadius: '6px',
            fontSize: '14px',
            fontWeight: 600,
            color: '#58a6ff',
          }}>
            Motia
          </span>
        </div>
      </header>

      {/* Search Section */}
      <section style={styles.searchSection}>
        <div style={styles.inputGroup}>
          <input
            type="text"
            placeholder="Enter transaction hash (0x...)"
            value={txHash}
            onChange={e => setTxHash(e.target.value)}
            style={styles.input}
            onKeyDown={e => e.key === 'Enter' && handleAnalyze()}
          />
          <select value={chain} onChange={e => setChain(e.target.value)} style={styles.select}>
            <option value="ethereum">Ethereum</option>
            <option value="polygon">Polygon</option>
            <option value="arbitrum">Arbitrum</option>
            <option value="optimism">Optimism</option>
            <option value="base">Base</option>
          </select>
          <button
            onClick={handleAnalyze}
            style={{ 
              ...styles.button, 
              ...(isLoading ? styles.buttonDisabled : {}),
              ...(isLoading ? { animation: 'pulse 1.5s infinite' } : {})
            }}
            disabled={isLoading}
            className="btn-glow"
          >
            {isLoading ? 'Analyzing...' : 'Analyze'}
          </button>
        </div>

        {/* Example transactions */}
        <div style={styles.exampleTxs}>
          <span style={{ fontSize: '12px', color: '#8b949e' }}>Try:</span>
          {EXAMPLE_TXS.map((tx, i) => (
            <button
              key={i}
              style={styles.exampleBtn}
              onClick={() => setTxHash(tx.hash)}
              className="hover-scale"
            >
              {tx.label}
            </button>
          ))}
        </div>
      </section>

      {/* Progress */}
      {renderProgress()}

      {/* Error State */}
      {status?.status === 'failed' && (
        <div style={{
          ...styles.card,
          borderColor: '#f85149',
          backgroundColor: 'rgba(248, 81, 73, 0.1)',
        }}>
          <div style={styles.cardTitle}>
            <span>❌</span>
            <span style={{ color: '#f85149' }}>Analysis Failed</span>
          </div>
          <div>{status.error || status.message}</div>
        </div>
      )}

      {/* Results */}
      {renderResults()}
    </div>
  )
}

// Utility function
function shortenAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr || 'Unknown'
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

export default TxScopeApp
