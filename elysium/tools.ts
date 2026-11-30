import { AetherApi, AetherClient, createAetherClient, isLaunchTypeId, LAUNCH_TYPE_IDS, NATIVE, resolveChain, type Destination, type LaunchInput, type UnsignedTx } from "@aether-pad/sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { formatUnits, getAddress, isAddress, parseUnits, type Address, type Hex } from "viem";
import { z } from "zod";

import type { Config } from "../shared/config.js";
import { run } from "../shared/result.js";

/**
 * The on-chain tools. They are full on Elysium and BNB Chain (both live); on any other chain the SDK refuses with a "coming soon" or
 * "trading only" error, which the agent gets as a readable tool error. Every tool here reads or BUILDS: the
 * transactions come back unsigned, as { chainId, to, data, value }.
 */

const address = z.string().refine((v) => isAddress(v, { strict: false }), "Not a 0x address.");
const chainArg = z.string().default("elysium").describe("Chain id. Elysium and BNB Chain are live; other chains answer coming soon.");
const decimal = z.string().regex(/^\d+(\.\d+)?$/, "A decimal number such as 0.01.");

export function txOut(client: AetherClient, tx: UnsignedTx) {
  return { chainId: tx.chainId, to: tx.to, data: tx.data, value: tx.value.toString(), valueFormatted: `${formatUnits(tx.value, client.info.nativeDecimals)} ${client.info.native}` };
}

export function registerElysiumTools(server: McpServer, cfg: Config, api: AetherApi) {
  const clients = new Map<string, AetherClient>();
  const client = (chain: string): AetherClient => {
    const id = resolveChain(chain).id;
    let c = clients.get(id);
    if (!c) {
      c = createAetherClient({ chain: id, api, ...(id === "elysium" && cfg.elysiumRpc ? { rpcUrl: [cfg.elysiumRpc, ...resolveChain("elysium").rpcs] } : {}) });
      clients.set(id, c);
    }
    return c;
  };
  const native = (c: AetherClient, wei: bigint) => `${formatUnits(wei, c.info.nativeDecimals)} ${c.info.native}`;

  server.registerTool(
    "quote_launch",
    {
      title: "Quote a launch",
      description: "What launching a coin costs now on Elysium (launch fee) and what an optional first buy gets. A first buy is capped at 5% of supply.",
      inputSchema: { chain: chainArg, firstBuy: decimal.default("0").describe("First buy in the native coin (HYPE on Elysium)."), taxBps: z.number().int().default(125).describe("Trade tax tier: 125, 225, 325, 425 or 575.") },
    },
    async ({ chain, firstBuy, taxBps }) =>
      run(async () => {
        const c = client(chain);
        const q = await c.quoteLaunch({ firstBuy: parseUnits(firstBuy, c.info.nativeDecimals), taxBps });
        return { chain: c.info.id, launchFee: native(c, q.launchFee), firstBuy: native(c, q.firstBuy), tokensOut: formatUnits(q.tokensOut, 18), overCap: q.overCap, maxFirstBuy: q.overCap ? native(c, q.quoteUsed) : null, total: native(c, q.value), launchesPaused: q.launchesPaused };
      }),
  );

  server.registerTool(
    "build_launch_tx",
    {
      title: "Build a launch transaction",
      description:
        "Builds an unsigned launch transaction for any of the 16 launch types (see launch_types), including a cross-chain destination. Returns { chainId, to, data, value } for the user's wallet to sign. With `from`, it also simulates the launch (eth_call, nothing sent) and returns the coin's future address.",
      inputSchema: {
        chain: chainArg,
        name: z.string().min(1).max(64),
        symbol: z.string().min(1).max(16),
        type: z.enum(LAUNCH_TYPE_IDS).default("creator"),
        description: z.string().max(1000).optional(),
        logo: z.string().url().optional().describe("Image URL."),
        website: z.string().optional(),
        twitter: z.string().optional(),
        telegram: z.string().optional(),
        taxBps: z.number().int().default(125),
        firstBuy: decimal.default("0").describe("First buy in the native coin."),
        quote: address.optional().describe("A pair token instead of the native coin (must be listed by the factory)."),
        creator: address.optional().describe("Someone else as the coin's creator."),
        team: z.array(z.object({ wallet: address, bps: z.number().int().min(1).max(10000) })).optional().describe("team type: 2-10 wallets, bps adding up to 10000."),
        treasury: address.optional().describe("treasury type: the wallet."),
        cause: address.optional().describe("cause type: a cause wallet the factory lists."),
        parent: address.optional().describe("fork type: the parent Aether coin."),
        person: z.object({ provider: z.enum(["x", "github"]), handle: z.string().optional(), providerUserId: z.string().optional() }).optional().describe("person type: the X or GitHub account (handle is looked up)."),
        repo: z.string().optional().describe("repo type: owner/repo or a github.com link."),
        destination: z.object({ chain: z.string(), address: z.string() }).optional().describe("crosschain type: the chain the share goes to (base, sol, ...) and the address there."),
        from: address.optional().describe("The wallet that will send it: used to simulate."),
        slippageBps: z.number().int().min(0).max(5000).default(100),
      },
    },
    async (a) =>
      run(async () => {
        const c = client(a.chain);
        if (!isLaunchTypeId(a.type)) throw new Error("Unknown launch type.");
        let person: LaunchInput["person"];
        if (a.type === "person") {
          if (!a.person) throw new Error("A person coin needs person: { provider, handle }.");
          const id = a.person.providerUserId ?? (a.person.handle ? (await api.account(a.person.provider, a.person.handle)).providerUserId : undefined);
          if (!id) throw new Error("Give the account's handle or providerUserId.");
          person = { provider: a.person.provider, providerUserId: id };
        }
        const built = await c.buildLaunch({
          name: a.name,
          symbol: a.symbol,
          type: a.type,
          description: a.description,
          logo: a.logo,
          socials: { website: a.website, twitter: a.twitter, telegram: a.telegram },
          taxBps: a.taxBps,
          firstBuy: parseUnits(a.firstBuy, c.info.nativeDecimals),
          quote: a.quote as Address | undefined,
          creator: a.creator as Address | undefined,
          team: a.team?.map((m) => ({ wallet: m.wallet as Address, bps: m.bps })),
          treasury: a.treasury as Address | undefined,
          cause: a.cause as Address | undefined,
          parent: a.parent as Address | undefined,
          person,
          repo: a.repo,
          destination: a.destination as Destination | undefined,
          slippageBps: a.slippageBps,
        });
        let simulation: Record<string, unknown> | null = null;
        if (a.from) {
          try {
            const balance = await c.public.getBalance({ address: getAddress(a.from) });
            simulation = { ok: true, token: await c.simulateLaunch(built, a.from as Address, { fund: balance < built.tx.value }), fundedForSimulation: balance < built.tx.value };
          } catch (e) {
            simulation = { ok: false, error: (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error).message };
          }
        }
        return {
          tx: txOut(c, built.tx),
          launchType: a.type,
          launchFee: native(c, built.launchFee),
          firstBuy: native(c, built.firstBuy),
          estTokens: formatUnits(built.estTokens, 18),
          minTokensOut: formatUnits(built.call.minTokensOut, 18),
          ...(built.refKey ? { refKey: built.refKey } : {}),
          simulation,
          note: "Unsigned. The user's wallet signs and sends it. The launch reverts if the factory's config changes before it is mined; build it again then.",
        };
      }),
  );

  server.registerTool(
    "quote_trade",
    {
      title: "Quote a trade",
      description: "What a buy (native coin in) or a sell (coins in) of an Aether coin pays now, from the DEX quoter, tax included. Flags the anti-sniper window.",
      inputSchema: { chain: chainArg, token: address, side: z.enum(["buy", "sell"]), amount: decimal.describe("Buy: native coin. Sell: coins."), slippageBps: z.number().int().min(0).max(5000).default(100) },
    },
    async ({ chain, token, side, amount, slippageBps }) =>
      run(async () => {
        const c = client(chain);
        const q = await c.quoteTrade(side, token as Address, parseUnits(amount, side === "buy" ? c.info.nativeDecimals : 18), slippageBps);
        const outDecimals = side === "buy" ? 18 : c.info.nativeDecimals;
        return { side, token: q.token, amountIn: amount, expectedOut: formatUnits(q.expectedOut, outDecimals), minOut: formatUnits(q.minOut, outDecimals), sniperWindowOpen: q.sniperWindowOpen, sniperWindowEndsAt: new Date(q.sniperWindowEndsAt * 1000).toISOString() };
      }),
  );

  const tradeSchema = {
    chain: chainArg,
    token: address,
    from: address.describe("The wallet that sends the trade and gets the coins."),
    slippageBps: z.number().int().min(0).max(5000).default(100),
  };

  server.registerTool(
    "build_buy_tx",
    {
      title: "Build a buy transaction",
      description: "Builds an unsigned buy of an Aether coin through the Aether router, with a slippage minimum. Returns the transaction and any approval to send first.",
      inputSchema: { ...tradeSchema, amount: decimal.describe("How much of the native coin to spend.") },
    },
    async ({ chain, token, from, amount, slippageBps }) =>
      run(async () => {
        const c = client(chain);
        const b = await c.buildBuy({ token: token as Address, from: from as Address, amountIn: parseUnits(amount, c.info.nativeDecimals), slippageBps });
        return { tx: txOut(c, b.tx), approvals: b.approvals.map((x) => txOut(c, x)), expectedTokens: formatUnits(b.expectedOut, 18), minTokens: formatUnits(b.minOut, 18), sniperWindowOpen: b.sniperWindowOpen, validFor: "5 minutes (deadline)" };
      }),
  );

  server.registerTool(
    "build_sell_tx",
    {
      title: "Build a sell transaction",
      description: "Builds an unsigned sell of an Aether coin through the Aether router. amount is in coins, or \"all\" for the wallet's whole balance. Returns the approval to send first when the router's allowance is short.",
      inputSchema: { ...tradeSchema, amount: z.union([decimal, z.literal("all")]) },
    },
    async ({ chain, token, from, amount, slippageBps }) =>
      run(async () => {
        const c = client(chain);
        const t = getAddress(token);
        const tokensIn =
          amount === "all"
            ? await c.public.readContract({ address: t, abi: [{ type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ name: "", type: "uint256" }] }] as const, functionName: "balanceOf", args: [getAddress(from)] })
            : parseUnits(amount, 18);
        if (tokensIn === 0n) throw new Error("The wallet holds none of that coin.");
        const b = await c.buildSell({ token: t, from: from as Address, amountIn: tokensIn, slippageBps });
        return { tx: txOut(c, b.tx), approvals: b.approvals.map((x) => txOut(c, x)), tokensIn: formatUnits(tokensIn, 18), expectedOut: native(c, b.expectedOut), minOut: native(c, b.minOut), validFor: "5 minutes (deadline)" };
      }),
  );

  server.registerTool(
    "coin_onchain",
    {
      title: "Aether coin on chain",
      description: "What the Aether contracts say about a coin: launch type, creator, pair, pot, curve progress, cross-chain destination, fee books.",
      inputSchema: { chain: chainArg, token: address },
    },
    async ({ chain, token }) =>
      run(async () => {
        const c = client(chain);
        const [coin, books] = await Promise.all([c.coin(token as Address), c.feeBooks(token as Address)]);
        return {
          ...coin,
          pairIsNative: coin.quote === NATIVE,
          pot: { owed: native(c, coin.pot.owed), paid: native(c, coin.pot.paid), nonce: coin.pot.nonce },
          progress: { ...coin.progress, quoteRaised: native(c, coin.progress.quoteRaised) },
          books: { coinOwed: native(c, books.coinOwed), creatorOwed: native(c, books.creatorOwed), directPaidOut: native(c, books.directPaidOut), potPaidOut: native(c, books.potPaidOut) },
          sniperWindowEndsAt: new Date(coin.sniperWindowEndsAt * 1000).toISOString(),
          explorer: `${c.info.explorer}/token/${coin.token}`,
        };
      }),
  );

  server.registerTool(
    "fees",
    {
      title: "Fees of a coin",
      description: "What a wallet can claim of an Aether coin's fees now (creator, team member, treasury) and its cashback, with the claim transactions to sign.",
      inputSchema: { chain: chainArg, token: address, wallet: address },
    },
    async ({ chain, token, wallet }) =>
      run(async () => {
        const c = client(chain);
        const t = token as Address;
        const [claimable, cashback] = await Promise.all([c.claimable(t, wallet as Address), c.cashbackOf(t, wallet as Address)]);
        return {
          claimable: native(c, claimable),
          cashback: native(c, cashback),
          claimTx: claimable > 0n ? txOut(c, c.buildClaimCreator(t)) : null,
          cashbackTx: cashback > 0n ? txOut(c, c.buildClaimCashback(t)) : null,
        };
      }),
  );

  server.registerTool(
    "build_claim_tx",
    {
      title: "Build a fee claim",
      description: "Builds an unsigned fee claim: creator (the creator's share; for a cross-chain coin its pot on this chain), cashback (a trader's credit) or beneficiary (pushes a Treasury or Cause coin's balance to its fixed wallet; anyone may).",
      inputSchema: { chain: chainArg, token: address, kind: z.enum(["creator", "cashback", "beneficiary"]).default("creator") },
    },
    async ({ chain, token, kind }) =>
      run(async () => {
        const c = client(chain);
        const t = token as Address;
        return txOut(c, kind === "creator" ? c.buildClaimCreator(t) : kind === "cashback" ? c.buildClaimCashback(t) : c.buildPayBeneficiary(t));
      }),
  );

  server.registerTool(
    "account_waiting",
    {
      title: "What waits for an X or GitHub account",
      description: "What waits in the Aether escrow for an X or GitHub account (Person coins, and Repo, Bag Work and other payouts to accounts without a wallet), whether a wallet is linked, and the claim transaction when it is.",
      inputSchema: { chain: chainArg, provider: z.enum(["x", "github"]), handle: z.string().min(1).max(64) },
    },
    async ({ chain, provider, handle }) =>
      run(async () => {
        const c = client(chain);
        const who = await api.account(provider, handle);
        const w = await c.accountWaiting({ provider, providerUserId: who.providerUserId });
        const live = w.link?.live ? w.link.wallet : null;
        return {
          provider,
          handle: who.handle,
          providerUserId: who.providerUserId,
          account: w.account,
          link: w.link ? { ...w.link, activeAt: new Date(w.link.activeAt * 1000).toISOString() } : null,
          balances: w.balances.map((b) => {
            const d = b.currency === NATIVE ? c.info.nativeDecimals : (c.pairs().find((p) => p.token === b.currency)?.decimals ?? 18);
            return { currency: b.symbol, address: b.currency, waiting: formatUnits(b.balance, d), paid: formatUnits(b.paid, d) };
          }),
          claimTx: live && w.balances[0]!.balance > 0n ? txOut(c, c.buildClaimAccount(w.account as Hex, { to: live })) : null,
          site: who.chains,
          howToClaim: w.link ? "The linked wallet sends claimTx (or anyone sends payAccount)." : "The account's owner signs in at aether-app.xyz with that X or GitHub account; a wallet is then linked on chain and can claim after the link delay.",
        };
      }),
  );
}
