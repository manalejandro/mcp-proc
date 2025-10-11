#!/usr/bin/env node
import { MCPProcFSServer } from './server.js';

async function main() {
  const server = new MCPProcFSServer();
  await server.run();
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
