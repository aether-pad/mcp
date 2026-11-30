import { AetherApi, CHAINS, CROSSCHAIN_DESTINATIONS, FEE_TIERS_BPS, LAUNCH_TYPES, resolveChain } from "@aether-pad/sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { run } from "./result.js";

const chainArg = z.string().default("sol").describe("Chain id: sol (default), elysium, bsc, hyperevm, base, eth, robinhood, arbitrum, avalanche, arc, monad, xlayer, stable, megaeth, tron.");

/** Shortens a market coin to what an agent needs to read. */
const brief = (c: Record<string, unknown>) => ({
  address: c.mint,
  name: c.name,
  symbol: c.symbol,
  priceUsd: c.priceUsd,
  mcapUsd: c.mcapUsd,
  liquidityUsd: c.liquidityUsd,
  volumeUsd: c.volumeUsd,
  changePct: c.changePct,
  holders: c.holders,
  createdAt: typeof c.createdAt === "number" ? new Date(c.createdAt).toISOString() : c.createdAt,
  launchpad: c.launchpad,
  curvePct: c.curvePct,
  top10Pct: c.top10Pct,
  devPct: c.devPct,
});

/** Tools on every chain: market data from Aether's public API, and the catalogues. */
export function registerMarketTools(server: McpServer, api: AetherApi) {
  server.registerTool(
    "chains",
    { title: "Chains", description: "The 15 chains Aether covers, Elysium first, with each one's launch status (live, coming soon, Pump.fun, trading only).", inputSchema: {} },
    async () =>
      run(async () =>
        CHAINS.map((c) => ({ id: c.id, name: c.name, gas: c.native, evmChainId: c.evmChainId ?? null, launch: c.launch, note: c.note ?? null, explorer: c.explorer })),
      ),
  );

  server.registerTool(
    "launch_types",
    {
      title: "Launch types",
      description: "The 16 Aether launch types: who a coin's share of each trade fee goes to, what each type needs at launch, and the trade tax tiers.",
      inputSchema: {},
    },
    async () =>
      run(async () => ({
        taxTiersBps: FEE_TIERS_BPS,
        crosschainDestinations: CROSSCHAIN_DESTINATIONS.map((d) => d.chain),
        types: LAUNCH_TYPES.map((t) => ({ id: t.id, index: t.index, name: t.name, short: t.short, explain: t.explain, payout: t.payout, needs: t.fields })),
      })),
  );

  server.registerTool(
    "market_trending",
    {
      title: "Trending coins",
      description: "Trending coins on a chain (default Solana), or on all chains with chain=all.",
      inputSchema: {
        chain: z.string().default("sol").describe("A chain id, or all."),
        window: z.enum(["1m", "5m", "1h", "6h", "24h"]).default("1h"),
        limit: z.number().int().min(1).max(100).default(20),
      },
    },
    async ({ chain, window, limit }) =>
      run(async () => {
        const a = await api.trending({ chain: chain === "all" ? "all" : resolveChain(chain).id, window, limit });
        return { chain: a.chain, window: a.window, coins: a.coins.map(brief) };
      }),
  );

  server.registerTool(
    "market_trenches",
    {
      title: "Trenches lanes",
      description: "The Trenches page of a chain (default Elysium): its lanes of new coins, coins close to graduating, and graduated coins.",
      inputSchema: { chain: chainArg, perLane: z.number().int().min(1).max(50).default(10) },
    },
    async ({ chain, perLane }) =>
      run(async () => {
        const a = await api.lanes({ chain: resolveChain(chain).id });
        const out: Record<string, unknown> = {};
        for (const [lane, v] of Object.entries(a)) out[lane] = Array.isArray(v) ? v.slice(0, perLane).map((c) => brief(c as Record<string, unknown>)) : v;
        return out;
      }),
  );

  server.registerTool(
    "market_coin",
    {
      title: "Coin info",
      description: "Market data for one coin: price, market cap, liquidity, volume, holders, pool, creator. Any chain (default Elysium).",
      inputSchema: { address: z.string().min(20).describe("The coin's address (a mint on Solana)."), chain: chainArg },
    },
    async ({ address, chain }) => run(async () => api.token(address, { chain: resolveChain(chain).id })),
  );

  server.registerTool(
    "market_search",
    {
      description: "Search coins by name, symbol or address on a chain (default Solana), or on all chains with chain=all.",
      inputSchema: { query: z.string().min(1).max(64), chain: z.string().default("sol") },
    },
    async ({ query, chain }) => run(async () => api.search(query, { chain: chain === "all" ? "all" : resolveChain(chain).id })),
  );

  server.registerTool(
    "market_holders",
    {
      title: "Top holders",
      description: "A coin's top holders. Any chain (default Elysium).",
      inputSchema: { address: z.string().min(20), chain: chainArg },
    },
    async ({ address, chain }) => run(async () => api.holders(address, { chain: resolveChain(chain).id })),
  );
}
