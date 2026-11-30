import { AetherError } from "@aether-pad/sdk";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/** JSON with bigints as decimal strings. */
export const json = (v: unknown): string => JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x), 2);

export const ok = (v: unknown): CallToolResult => ({ content: [{ type: "text", text: json(v) }] });

export const error = (message: string, code?: string): CallToolResult => ({ isError: true, content: [{ type: "text", text: json({ error: message, ...(code ? { code } : {}) }) }] });

/** Runs a tool body; an SDK refusal or any failure comes back as a tool error the agent can read, not a crash. */
export async function run(fn: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return ok(await fn());
  } catch (e) {
    if (e instanceof AetherError) return error(e.message, e.code);
    const err = e as { shortMessage?: string; message?: string };
    return error(err.shortMessage ?? err.message ?? String(e));
  }
}
