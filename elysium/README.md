# Elysium

> **Live.** Every tool of this server works on Elysium; it is the default `chain` of the on-chain (launch/trade) tools, though Solana is the default for market data.

| | |
| --- | --- |
| Chain id | 99901 |
| Gas coin | HYPE |
| Public RPC | https://rpc.elysium.kinetiq.xyz (set your own with `AETHER_RPC_ELYSIUM`) |
| Explorer | https://elyscan.live |

Tools on Elysium: `quote_launch`, `build_launch_tx` (all 16 launch types, including a cross-chain destination),
`quote_trade`, `build_buy_tx`, `build_sell_tx`, `coin_onchain`, `fees`, `build_claim_tx`, `account_waiting`, the
market tools, and `send_transaction` when signing is on. The contract addresses are in the SDK's
[`elysium/` folder](https://github.com/aether-pad/sdk/tree/main/elysium).

A coin to try reads with: `0x96aB8b37d1f9FA75dd1289E14B6783b3CFfD4979` (a Creator coin).
