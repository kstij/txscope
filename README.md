# TxScope — AI Transaction Execution Explainer

<p align="center">
  <img src="https://img.shields.io/badge/Motia-Powered-blue?style=for-the-badge" alt="Motia Powered" />
  <img src="https://img.shields.io/badge/TypeScript-100%25-blue?style=for-the-badge" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Hackathon-MotiaHack25-green?style=for-the-badge" alt="MotiaHack25" />
</p>

> 🏆 **Built for Backend Reloaded** — December 15-21, 2025

## 🎯 What is TxScope?

TxScope is an **AI-powered transaction explainer** that answers one question:

> **"Why did this blockchain transaction behave the way it did?"**

Unlike traditional block explorers that just show raw data, TxScope:
- **Reconstructs** the full internal execution of any transaction
- **Visualizes** every contract call and sub-call as an interactive tree
- **Explains** failures, gas usage, and state changes in human-readable language
- **Provides** step-by-step replay for understanding complex transactions

## 🏗️ Architecture

TxScope is built on **Motia's unified backend framework**, leveraging Steps and Workflows as the core primitive:

```
┌─────────────────────────────────────────────────────────────────┐
│                         TxScope Flow                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   [API Step]              [Event Steps - Pipeline]               │
│   ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐  │
│   │ Analyze  │───▶│  Fetch   │───▶│  Build   │───▶│ Analyze  │  │
│   │   TX     │    │  Trace   │    │CallGraph │    │  State   │  │
│   └──────────┘    └──────────┘    └──────────┘    └──────────┘  │
│        │                                               │         │
│        │                                               ▼         │
│        │              ┌──────────────────────────────────┐       │
│        │              │       Generate Explanation        │       │
│        │              │        (AI-Powered Step)          │       │
│        │              └──────────────────────────────────┘       │
│        │                              │                          │
│        ▼                              ▼                          │
│   ┌──────────┐              ┌──────────────────┐                 │
│   │  State   │◀─────────────│  Stream Updates  │                 │
│   │  Store   │              │  (Real-time)     │                 │
│   └──────────┘              └──────────────────┘                 │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Motia Steps Used

| Step | Type | Description |
|------|------|-------------|
| `AnalyzeTransaction` | API | Entry point - accepts tx hash, starts workflow |
| `GetAnalysisStatus` | API | Check analysis status and retrieve results |
| `HealthCheck` | API | System health check endpoint |
| `FetchTransactionTrace` | Event | Fetches tx data from blockchain RPC |
| `BuildCallGraph` | Event | Transforms raw traces into structured call graph |
| `AnalyzeStateChanges` | Event | Detects transfers, approvals, state mutations |
| `GenerateExplanation` | Event | AI-powered human-readable explanation |

### Key Features

- ✅ **Event-driven workflow** with Motia's built-in queuing
- ✅ **Real-time streaming** for analysis progress updates
- ✅ **State management** for persisting analysis results
- ✅ **Full observability** with Motia Workbench
- ✅ **Multi-language ready** (TypeScript now, Python AI agents possible)

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- npm or pnpm

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/txscope.git
cd txscope

# Install dependencies
npm install

# Start development server
npm run dev
```

### Environment Variables (Optional)

Create a `.env` file for enhanced features:

```env
# RPC endpoints (uses public RPCs if not set)
ETHEREUM_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/YOUR_KEY
POLYGON_RPC_URL=https://polygon-mainnet.g.alchemy.com/v2/YOUR_KEY

# AI provider (uses rule-based fallback if not set)
OPENAI_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini
```

### Access

- **Frontend**: http://localhost:3000
- **Motia Workbench**: http://localhost:3000 (workflow visualization)
- **API**: http://localhost:3000/api

## 📡 API Reference

### POST /api/analyze

Start analyzing a transaction.

```bash
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "transactionHash": "0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060",
    "chain": "ethereum"
  }'
```

**Response:**
```json
{
  "id": "analysis_1703123456789_0x5c504ed4",
  "status": "pending",
  "message": "Transaction analysis started. Use the analysis ID to check status."
}
```

### GET /api/analysis/:id

Check analysis status and get results.

```bash
curl http://localhost:3000/api/analysis/analysis_1703123456789_0x5c504ed4
```

**Response (completed):**
```json
{
  "id": "analysis_1703123456789_0x5c504ed4",
  "status": "completed",
  "progress": 100,
  "message": "Analysis complete",
  "result": {
    "transaction": { ... },
    "callGraph": { ... },
    "stateChanges": [ ... ],
    "intent": {
      "category": "swap",
      "protocol": "Uniswap",
      "summary": "Swapped 1.5 ETH for 2,847 USDC"
    },
    "explanation": {
      "summary": "✅ SUCCESS: Swapped 1.5 ETH for 2,847 USDC via Uniswap",
      "forBeginners": "🔄 What happened? You exchanged ETH for USDC...",
      "stepByStep": [ ... ]
    }
  }
}
```

## 🧠 How It Works

### 1. Trace Ingestion
Fetches full transaction trace using `debug_traceTransaction` RPC call, along with transaction receipt and logs.

### 2. Call Graph Builder
Transforms raw trace into a structured tree:
- Decodes function signatures
- Identifies known contracts (Uniswap, Aave, etc.)
- Extracts revert reasons from failed calls

### 3. State Change Analyzer
Detects:
- ETH transfers
- ERC20/ERC721 token transfers
- Token approvals
- Contract creations/destructions

### 4. Gas Attribution Engine
- Calculates gas usage per call
- Identifies expensive operations
- Detects inefficiencies (failed subcalls, redundant calls)
- Generates optimization recommendations

### 5. AI Explanation Engine
- Infers transaction intent (swap, transfer, mint, stake, etc.)
- Analyzes failures and suggests fixes
- Generates beginner-friendly explanations
- Creates step-by-step replay

## 🎨 UI Features

- **Interactive Call Graph** - Visualize nested contract calls
- **State Change Timeline** - See what tokens moved
- **Gas Breakdown** - Understand where gas went
- **Step-by-Step Replay** - Walk through execution
- **Real-time Progress** - Watch analysis happen live

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| Backend Framework | **Motia** |
| Language | TypeScript |
| Frontend | React (embedded) |
| State | Motia State Store |
| Queuing | Motia BullMQ |
| Streaming | Motia Streams |
| Blockchain | Ethereum JSON-RPC |
| AI (optional) | OpenAI GPT-4 |

## 📊 Judging Criteria Alignment

### Real-World Impact ⭐
TxScope solves a **real problem**: understanding blockchain transactions is hard. This tool makes it accessible to developers, auditors, and even non-technical users.

### Creativity & Innovation ⭐
- Novel use of Motia's **event-driven workflows** for multi-stage analysis
- **Real-time streaming** for progress updates
- **AI-powered explanations** that go beyond raw data

### Technical Excellence ⭐
- Clean separation of concerns with Motia Steps
- Type-safe throughout with TypeScript + Zod
- Comprehensive error handling and fallbacks
- Production-ready architecture

### Developer Experience ⭐
- Simple API (`POST /analyze`, `GET /status`)
- Beautiful UI with zero configuration
- Works with public RPCs out of the box
- Full observability via Motia Workbench

## 🔮 Future Enhancements

- [ ] Support for more chains (Solana, etc.)
- [ ] Historical transaction comparison
- [ ] Smart contract source code integration
- [ ] Simulation mode for pending transactions
- [ ] Export to PDF/Markdown reports
- [ ] Python AI agents for advanced analysis

## 📝 License

MIT License - feel free to use and modify!

---

<p align="center">
  Built with ❤️ for <b>Backend Reloaded</b>
  <br/>
  <a href="https://motia.dev">Motia</a> • <a href="https://wemakedevs.org">WeMakeDevs</a>
</p>
