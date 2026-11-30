#!/usr/bin/env node
/** The Aether MCP server over stdio. Configure it with environment variables (see README.md). */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { loadConfig } from "./shared/config.js";
import { createServer } from "./shared/server.js";

const cfg = loadConfig();
const server = createServer(cfg);
await server.connect(new StdioServerTransport());
console.error(`Aether MCP server running on stdio (signing ${cfg.signing ? "ON" : "off"}).`);
