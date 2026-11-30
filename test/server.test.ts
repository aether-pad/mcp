/**
 * The server through a real MCP client (in memory). Nothing here sends a transaction: the signing tool is only
 * checked for what it refuses. The live part reads Elysium and aether-app.xyz and skips itself offline.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { generatePrivateKey } from "viem/accounts";
import { describe, expect, it } from "vitest";

import { loadConfig } from "../shared/config.js";
import { createServer } from "../shared/server.js";

const TEST_COIN = "0x96aB8b37d1f9FA75dd1289E14B6783b3CFfD4979";
const SOMEONE = "0x00000000000000000000000000000000000A37e5";

async function connect(env: NodeJS.ProcessEnv = {}) {
  const server = createServer(loadConfig(env));
  const client = new Client({ name: "test", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

type Text = { content: { type: string; text: string }[]; isError?: boolean };
const call = async (client: Client, name: string, args: Record<string, unknown> = {}) => {
  const r = (await client.callTool({ name, arguments: args })) as Text;
  return { isError: r.isError === true, body: JSON.parse(r.content[0]!.text) as Record<string, unknown> & { code?: string; error?: string } };
};

async function reachable(): Promise<boolean> {
  if (process.env.AETHER_OFFLINE === "1") return false;
  try {
    const [rpc, site] = await Promise.all([
      fetch("https://rpc.elysium.kinetiq.xyz", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }), signal: AbortSignal.timeout(8000) }),
      fetch("https://aether-app.xyz/api/evm/config", { signal: AbortSignal.timeout(8000) }),
    ]);
    return rpc.ok && site.ok;
  } catch {
    return false;
  }
}
const online = await reachable();

describe("tools", () => {
  it("lists the tools, without signing by default", async () => {
    const client = await connect();
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const n of ["chains", "launch_types", "market_trending", "market_trenches", "market_coin", "market_search", "quote_launch", "build_launch_tx", "quote_trade", "build_buy_tx", "build_sell_tx", "coin_onchain", "fees", "build_claim_tx", "account_waiting", "chain_notes"])
      expect(names).toContain(n);
    expect(names).not.toContain("send_transaction");
  });

  it("serves the catalogues", async () => {
    const client = await connect();
    const types = await call(client, "launch_types");
    expect((types.body.types as unknown[]).length).toBe(16);
    const chains = (await call(client, "chains")).body as unknown as { id: string }[];
    expect(chains).toHaveLength(15);
    expect(chains[0]!.id).toBe("elysium");
  });

  it("answers coming soon and trading only off Elysium", async () => {
    const client = await connect();
    const bsc = await call(client, "build_launch_tx", { chain: "bsc", name: "X", symbol: "X" });
    expect(bsc.isError).toBe(true);
    expect(bsc.body.code).toBe("coming_soon");
    const stable = await call(client, "build_buy_tx", { chain: "stable", token: TEST_COIN, from: SOMEONE, amount: "0.01" });
    expect(stable.body.code).toBe("trading_only");
  });

  it("needs a real key to turn signing on", () => {
    expect(() => loadConfig({ AETHER_ENABLE_SIGNING: "1" })).toThrow(/AETHER_PRIVATE_KEY/);
    expect(loadConfig({ AETHER_PRIVATE_KEY: generatePrivateKey() }).signing).toBeNull();
  });

  it("with signing on, refuses foreign targets and values over the cap before anything is sent", async () => {
    const client = await connect({ AETHER_ENABLE_SIGNING: "1", AETHER_PRIVATE_KEY: generatePrivateKey(), AETHER_MAX_VALUE: "0.1" });
    const names = (await client.listTools()).tools.map((t) => t.name);
    expect(names).toContain("send_transaction");
    const foreign = await call(client, "send_transaction", { to: SOMEONE, data: "0x", value: "0" });
    expect(foreign.isError).toBe(true);
    expect(foreign.body.error).toMatch(/Refused/);
    const big = await call(client, "send_transaction", { to: "0x8D470bC0E99CB76CbBBeDCA24a184b162B585E04", data: "0x", value: (10n ** 18n).toString() });
    expect(big.body.error).toMatch(/AETHER_MAX_VALUE/);
  });
});

describe.skipIf(!online)("live reads (Elysium and aether-app.xyz)", () => {
  it("reads trending and the Trenches on Elysium", async () => {
    const client = await connect();
    const t = await call(client, "market_trending", { chain: "elysium", limit: 3 });
    expect(t.isError).toBe(false);
    expect(t.body.chain).toBe("elysium");
    const lanes = await call(client, "market_trenches", { perLane: 2 });
    expect(lanes.isError).toBe(false);
  });

  it("reads the test coin on chain and builds a buy", async () => {
    const client = await connect();
    const coin = await call(client, "coin_onchain", { token: TEST_COIN });
    expect(coin.body.launchType).toBe("creator");
    const buy = await call(client, "build_buy_tx", { token: TEST_COIN, from: SOMEONE, amount: "0.0001" });
    expect(buy.isError).toBe(false);
    expect((buy.body.tx as { to: string }).to).toBe("0x8D470bC0E99CB76CbBBeDCA24a184b162B585E04");
  });

  it("builds and simulates a cross-chain launch", async () => {
    const client = await connect();
    const r = await call(client, "build_launch_tx", { name: "MCP Simulation", symbol: "MCPS", type: "crosschain", destination: { chain: "base", address: SOMEONE }, from: SOMEONE, firstBuy: "0.0005" });
    expect(r.isError).toBe(false);
    expect((r.body.simulation as { ok: boolean }).ok).toBe(true);
  });

  it("quotes a launch and reads an account's escrow", async () => {
    const client = await connect();
    const q = await call(client, "quote_launch", { firstBuy: "0.001" });
    expect(q.isError).toBe(false);
    const acct = await call(client, "account_waiting", { provider: "github", handle: "octocat" });
    expect(acct.isError).toBe(false);
    expect(acct.body.providerUserId).toBe("583231");
  });
});
