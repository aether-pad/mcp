import { AetherApi } from "@aether-pad/sdk";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerElysiumTools } from "../elysium/tools.js";
import { CHAIN_NOTES } from "../chains.js";
import type { Config } from "./config.js";
import { registerMarketTools } from "./market.js";
import { ok } from "./result.js";
import { registerSigningTools } from "./signing.js";

export const VERSION = "0.1.0";

const INSTRUCTIONS = `Aether (aether-app.xyz) is a launchpad and trading terminal. Elysium (chain 99901, gas HYPE) is live and the default chain of every tool.
Market tools work on all 15 chains. Launch and trade tools build UNSIGNED transactions ({ chainId, to, data, value }) for the user's own wallet; they never hold a key.
Other EVM chains are coming soon (their tools answer "coming soon"), Solana launches go through Pump.fun on the Aether site, Stable and Tron are trading only.
Quote before you build, show the user the numbers, and never present a trade as advice.`;

/** The Aether MCP server with every tool registered. */
export function createServer(cfg: Config): McpServer {
  const server = new McpServer({ name: "aether", version: VERSION }, { instructions: INSTRUCTIONS });
  const api = new AetherApi({ baseUrl: cfg.apiUrl });
  registerMarketTools(server, api);
  registerElysiumTools(server, cfg, api);
  registerSigningTools(server, cfg, api);
  server.registerTool(
    "chain_notes",
    { title: "Chain notes", description: "What works on each chain through this server: full tools on Elysium, coming soon or trading only elsewhere.", inputSchema: {} },
    async () => ok({ signing: cfg.signing ? "on (the user's own key)" : "off: every write tool returns an unsigned transaction", chains: CHAIN_NOTES }),
  );
  return server;
}
