/** Elysium through the Aether MCP server: the live chain and the default of every tool. */
export { registerElysiumTools } from "./tools.js";

export const note = {
  chain: "elysium",
  name: "Elysium",
  status: "live",
  summary: "Live: every tool works. Chain 99901, gas HYPE, explorer https://elyscan.live.",
  tools: "All tools: market data, quote_launch, build_launch_tx (all 16 types), quote_trade, build_buy_tx, build_sell_tx, coin_onchain, fees, build_claim_tx, account_waiting, and send_transaction when signing is on.",
} as const;
