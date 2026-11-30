import { AetherApi, createAetherClient, resolveChain } from "@aether-pad/sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createWalletClient, decodeFunctionData, formatUnits, getAddress, http, isAddress, isAddressEqual, parseAbi, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { z } from "zod";

import type { Config } from "./config.js";
import { run } from "./result.js";

const approveAbi = parseAbi(["function approve(address spender, uint256 amount) returns (bool)"]);

/**
 * Signing, OFF by default. It is registered only when the user sets AETHER_ENABLE_SIGNING=1 and their own key in
 * AETHER_PRIVATE_KEY. It signs only transactions to the chain's Aether contracts (factory, router, fee vault, escrow)
 * or an ERC-20 approval of the Aether router or factory, never above AETHER_MAX_VALUE of the native coin, and only
 * after an eth_call of the same transaction succeeds. The key never leaves this process and no tool returns it.
 */
export function registerSigningTools(server: McpServer, cfg: Config, api: AetherApi) {
  if (!cfg.signing) return;
  const account = privateKeyToAccount(cfg.signing.key);
  const maxValue = cfg.signing.maxValueWei;

  server.registerTool(
    "signer_address",
    { title: "Signing wallet", description: "The address of the wallet this server signs with (signing is on), its balance on a chain, and the value cap per transaction.", inputSchema: { chain: z.string().default("elysium") } },
    async ({ chain }) =>
      run(async () => {
        const c = createAetherClient({ chain, api });
        const balance = await c.public.getBalance({ address: account.address });
        return { address: account.address, chain: c.info.id, balance: `${formatUnits(balance, c.info.nativeDecimals)} ${c.info.native}`, maxValuePerTx: `${formatUnits(maxValue, c.info.nativeDecimals)} ${c.info.native}` };
      }),
  );

  server.registerTool(
    "send_transaction",
    {
      title: "Sign and send a transaction",
      description:
        "Signs and sends a transaction built by build_launch_tx, build_buy_tx, build_sell_tx (and its approvals), build_claim_tx or account_waiting, with the user's own key. Only Aether contracts and router/factory approvals are accepted, under the value cap. It simulates first and waits for the receipt. REAL MONEY: only call this when the user has asked for this exact transaction.",
      inputSchema: {
        chain: z.string().default("elysium"),
        to: z.string().refine((v) => isAddress(v, { strict: false })),
        data: z.string().regex(/^0x([0-9a-fA-F]{2})*$/),
        value: z.string().regex(/^\d+$/).default("0").describe("In wei (the tx's value field)."),
      },
    },
    async (a) =>
      run(async () => {
        const c = createAetherClient({ chain: a.chain, api, ...(resolveChain(a.chain).id === "elysium" && cfg.elysiumRpc ? { rpcUrl: [cfg.elysiumRpc, ...resolveChain("elysium").rpcs] } : {}) });
        const k = c.contracts("Sending transactions");
        const to = getAddress(a.to);
        const data = a.data as Hex;
        const value = BigInt(a.value);
        if (value > maxValue) throw new Error(`The value is above AETHER_MAX_VALUE (${formatUnits(maxValue, c.info.nativeDecimals)} ${c.info.native}).`);
        const aether = [k.factory, k.router, k.feeVault, k.escrow].some((x) => isAddressEqual(x, to));
        if (!aether) {
          let spender: Address | null = null;
          try {
            const d = decodeFunctionData({ abi: approveAbi, data });
            spender = d.args[0];
          } catch {
            spender = null;
          }
          if (!spender || value !== 0n || !(isAddressEqual(spender, k.router) || isAddressEqual(spender, k.factory)))
            throw new Error("Refused: only transactions to the Aether contracts, or an approval of the Aether router or factory, are signed here.");
        }
        await c.public.call({ account: account.address, to, data, value });
        const wallet = createWalletClient({ account, chain: c.chain, transport: http(c.info.id === "elysium" && cfg.elysiumRpc ? cfg.elysiumRpc : c.info.rpcs[0]) });
        const hash = await wallet.sendTransaction({ account, chain: c.chain, to, data, value });
        const receipt = await c.public.waitForTransactionReceipt({ hash });
        return { hash, status: receipt.status, block: receipt.blockNumber, gasUsed: receipt.gasUsed, explorer: `${c.info.explorer}/tx/${hash}` };
      }),
  );
}
