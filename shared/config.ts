import { parseEther, type Hex } from "viem";

/** Settings, all from the environment. Nothing here is required: by default the server reads and builds only. */
export interface Config {
  /** Aether's public API (market data). AETHER_API_URL, default https://aether-app.xyz. */
  apiUrl: string;
  /** Your own Elysium RPC, tried before the public ones. AETHER_RPC_ELYSIUM. */
  elysiumRpc?: string;
  /** Signing: only when AETHER_ENABLE_SIGNING=1 AND AETHER_PRIVATE_KEY is set. Off by default. */
  signing: { key: Hex; maxValueWei: bigint } | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const key = env.AETHER_PRIVATE_KEY?.trim();
  const on = env.AETHER_ENABLE_SIGNING === "1" || env.AETHER_ENABLE_SIGNING === "true";
  let signing: Config["signing"] = null;
  if (on) {
    if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("AETHER_ENABLE_SIGNING is on but AETHER_PRIVATE_KEY is not a 0x-prefixed 32-byte hex key.");
    signing = { key: key as Hex, maxValueWei: parseEther(env.AETHER_MAX_VALUE ?? "0.5") };
  }
  return {
    apiUrl: env.AETHER_API_URL?.trim() || "https://aether-app.xyz",
    ...(env.AETHER_RPC_ELYSIUM?.trim() ? { elysiumRpc: env.AETHER_RPC_ELYSIUM.trim() } : {}),
    signing,
  };
}
