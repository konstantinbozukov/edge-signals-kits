# edge-signals-kits

[![Edge Signals on x402-list](https://x402-list.com/badge/edge-signals.svg)](https://x402-list.com/services/edge-signals?utm_source=badge&utm_medium=referral&utm_campaign=embed)
[![x402 Router: Verified Live (Edge Signals)](https://x402route.com/badge/signals.edge.report.svg)](https://x402route.com/status/signals.edge.report)
[![x402 Router: Verified Live (Pathmint)](https://x402route.com/badge/pathmint.edge.report.svg)](https://x402route.com/status/pathmint.edge.report)

Drop-in integrations so AI agents can **pay** for and call [**Edge Signals**](https://signals.edge.report) (HTTP + MCP, x402 USDC on Base) and [**Pathmint**](https://pathmint.edge.report) (verify-before-pay, MCP).

No API keys — fund a Base wallet with USDC and pay per call. **Never commit a private key**; all examples read the payer from `X402_PAYER_PRIVATE_KEY` (or `EDGE_SIGNALS_PAYER_PRIVATE_KEY`).

## Token Verdict (hero SKU)

**Token Verdict** is a $0.01 pre-trade due-diligence call for ERC-20s on Base (and other EVM chains): `GET /v1/token-verdict?token={contract}&chain=base` returns a letter grade (A–F), band (`SAFE` | `CAUTION` | `AVOID`), score 0–100, and human-readable reasons combining honeypot/security scanners, on-chain metadata, and liquidity signals — use it before swaps, bridges, or treasury allocation instead of guessing from a contract address alone.

Discovery: [catalog](https://signals.edge.report/v1/catalog) · [OpenAPI](https://signals.edge.report/openapi.json) · [agent card](https://signals.edge.report/.well-known/agent.json)

## Newer routes

| Route | Price | What it returns |
| --- | --- | --- |
| [`GET /v1/trade/preflight?token={contract}&chain=base&wallet={address}`](https://signals.edge.report/v1/trade/preflight?token=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&chain=base&ref=edge-signals-kits) (Edge Signals) | $0.05 | Composite trade preflight for agents: live gas on the chosen chain, graded token verdict (honeypot + liquidity), and optional wallet native-gas/nonce/ERC-20 readiness. Returns GO \| CAUTION \| BLOCK with isolated subcheck degradation. MCP tool: `trade_preflight`. |
| [`GET /v1/gas/multi`](https://signals.edge.report/v1/gas/multi?ref=edge-signals-kits) (Edge Signals) | $0.003 | Multi-chain live gas snapshot: base fee, priority fee, and legacy gasPrice in gwei on Base, Ethereum, Arbitrum, and Optimism in one call; optional `chains` query limits the set. MCP tool: `gas_multi_chain`. |
| [`GET /v1/token/history?id=ethereum&hours=24`](https://signals.edge.report/v1/token/history?id=ethereum&hours=24&ref=edge-signals-kits) (Edge Signals) | $0.003 | Recent USD price time series for one token (CoinGecko id or Base ERC20 contract): hourly or daily buckets, min/max and change over 1–168 hours. MCP tool: `token_price_history`. |
| [`GET /v1/seller/vet?url=https://EXAMPLE/paid`](https://pathmint.edge.report/v1/seller/vet?url=https://EXAMPLE/paid&ref=edge-signals-kits) (Pathmint) | $0.08 | BEFORE YOU PAY bundle combining ping (live 402 vs ghost), listing-check (Bazaar vs live 402), and seller-payments (on-chain inbound payment history) in one call. MCP tool: `pathmint_seller_vet`. |

## Repo layout

| Path | Purpose |
| --- | --- |
| [`quickstarts/`](quickstarts/) | ~10-line paid Token Verdict calls (Node, Python, curl) |
| [`langchain/js`](langchain/js/) | npm `@konstantinbozukov/edge-signals-langchain` |
| [`langchain/python`](langchain/python/) | PyPI-style `edge-signals-langchain` |
| [`crewai/`](crewai/) | CrewAI tool example |
| [`openai-agents/`](openai-agents/) | OpenAI Agents SDK tool example |
| [`elizaos/`](elizaos/) | `@konstantinbozukov/plugin-edge-signals` (pre-swap action + verdict provider) |
| [`starters/agentic-markets/`](starters/agentic-markets/) | ETHGlobal Agentic Markets hackathon starter (x402 + spend caps + Token Verdict) |
| [`agentos/token-verdict/`](agentos/token-verdict/) | AgentOS skill — install with `agentos skills install … --source github` |

## MCP configuration

Both services expose **Streamable HTTP MCP**. Wire them in your host; payment for tool calls still uses x402 on the underlying HTTP resources (configure wallet env vars in the host or use AgentCash: `npx agentcash add https://signals.edge.report`).

### Cursor (`~/.cursor/mcp.json` or project MCP)

```json
{
  "mcpServers": {
    "edge-signals": {
      "url": "https://signals.edge.report/mcp"
    },
    "pathmint": {
      "url": "https://pathmint.edge.report/mcp"
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "edge-signals": {
      "type": "http",
      "url": "https://signals.edge.report/mcp"
    },
    "pathmint": {
      "type": "http",
      "url": "https://pathmint.edge.report/mcp"
    }
  }
}
```

### Docker (MCP gateway / `docker-mcp`)

```yaml
# Example: extend your MCP catalog with remote HTTP servers
services:
  mcp-gateway:
    image: ghcr.io/modelcontextprotocol/gateway:latest
    environment:
      MCP_SERVERS: |
        {
          "edge-signals": { "url": "https://signals.edge.report/mcp" },
          "pathmint": { "url": "https://pathmint.edge.report/mcp" }
        }
    ports:
      - "8080:8080"
```

Pathmint tools (from [`/v1/agent-tools.json`](https://pathmint.edge.report/v1/agent-tools.json)): `ping_x402_before_pay` ($0.01), listing check, seller payments, pay-clearance (stake ≥ $0.50), live-seller compile, Messari gate. Edge Signals MCP tools include `token_verdict_before_buy` and `token_risk_before_buy`. Newer MCP tools: Edge Signals `trade_preflight` ($0.05), `gas_multi_chain` ($0.003), `token_price_history` ($0.003), and the free `edge_signals_market_pulse`; Pathmint `pathmint_seller_vet` ($0.08) and the free `pathmint_probe_basic`.

### How paid MCP calls work

Free preview tools answer immediately with **no payment**: `edge_signals_market_pulse` on [Edge Signals](https://signals.edge.report/mcp?ref=edge-signals-kits) and `pathmint_probe_basic` on [Pathmint](https://pathmint.edge.report/mcp?ref=edge-signals-kits).

Paid MCP tools do **not** settle USDC inside Claude or Cursor by themselves. When you invoke a paid tool without an attached x402 payer, the host still gets a normal tool result that includes the HTTP **`pay_url`**, quoted price, and x402 payment requirements (USDC on Base)—not the paid JSON body. To fetch paid results end-to-end, pair the underlying HTTP route with an x402-capable client such as [`@x402/fetch`](https://www.npmjs.com/package/@x402/fetch) or the scripts in [`quickstarts/`](quickstarts/).

## Quick start

```bash
export X402_PAYER_PRIVATE_KEY=0x...   # Base wallet with USDC — never commit this
cd quickstarts && node node.mjs       # or python3 python.py
```

## x402 reference

Paid retries use the **x402 v2** `PAYMENT-SIGNATURE` request header (legacy v1 used `X-PAYMENT`). The server's **`PAYMENT-REQUIRED`** response header on HTTP 402 is authoritative for price and payment requirements.

| Service | Base URL | Pay to | Network |
| --- | --- | --- | --- |
| Edge Signals | `https://signals.edge.report` | `0xE2520f1497ee47645072a6214304807BC3340D58` | `eip155:8453` (Base USDC) |
| Pathmint | `https://pathmint.edge.report` | same | same |

Facilitator (CDP): `https://api.cdp.coinbase.com/platform/v2/x402`

## License

MIT