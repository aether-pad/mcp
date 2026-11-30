import { note as elysium } from "./elysium/index.js";
import { note as bsc } from "./bsc/index.js";
import { note as hyperevm } from "./hyperevm/index.js";
import { note as solana } from "./solana/index.js";
import { note as base } from "./base/index.js";
import { note as ethereum } from "./ethereum/index.js";
import { note as robinhood } from "./robinhood/index.js";
import { note as arbitrum } from "./arbitrum/index.js";
import { note as avalanche } from "./avalanche/index.js";
import { note as arc } from "./arc/index.js";
import { note as monad } from "./monad/index.js";
import { note as xlayer } from "./xlayer/index.js";
import { note as stable } from "./stable/index.js";
import { note as megaeth } from "./megaeth/index.js";
import { note as tron } from "./tron/index.js";

/** What works on each chain, Elysium first. */
export const CHAIN_NOTES = [elysium, bsc, hyperevm, solana, base, ethereum, robinhood, arbitrum, avalanche, arc, monad, xlayer, stable, megaeth, tron] as const;
