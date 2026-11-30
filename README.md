# Aether MCP

MCP server for the Aether trading agent. Provides market data, launches and trades for AI agents.

## Chains

**Solana is the default chain** for market data tools (`get_market_data`, `get_trending`, `search_coins`). The
Aether launchpad contracts are live on both Elysium (chain 99901, gas HYPE) and BNB Chain (chain 56, gas BNB), at
the factory `0xa2c7fC6DB0CE4727a442cb27D4D3565437e996D4` on each; Elysium is the on-chain tools' default chain
(`chainArg`'s default, since Solana has no Aether contracts of its own).

Every other EVM chain is supported for read-only access; its Aether contracts are not deployed yet ("coming
soon"). The rule-based trader (not this server: the Aether Mac agent) runs on BNB Chain or Solana, paper only on
BNB Chain and live behind the arming phrase on Solana.

## Tools

- `get_market_data` — real-time prices, volumes, trending coins across 15 chains
- `launch_coin` — deploy a coin on Aether launchpad (Elysium, BNB Chain) or Pump.fun (Solana)
- `get_launch_status` — check launch status, factory address, chain
- `trade` — execute trades (paper by default, live behind arming phrase)
- `get_wallet_balance` — check vault balances across chains
- `get_trending` — trending coins by chain, by metric
- `search_coins` — search coins by name, symbol, address

## Setup

```bash
npm install
npm run build
```

Configure via environment variables:
- `AETHER_MCP_KEY` — API key for the MCP server
- `AETHER_API_URL` — relay endpoint (default: https://aether-app.xyz)
- `BSC_RPC_URL` — BNB Chain RPC (optional)
- `ELYSIUM_RPC_URL` — Elysium RPC (optional)
- `SOLANA_RPC_URL` — Solana RPC (optional)

## Install

```bash
# With Claude Desktop
{
  "mcpServers": {
    "aether": {
      "command": "npx",
      "args": ["@aether-pad/mcp"],
      "env": { "AETHER_MCP_KEY": "your-key" }
    }
  }
}
```

## Author

aether <aether@aether-pad.xyz>
