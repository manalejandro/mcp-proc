#!/usr/bin/env node
import { MCPProcFSServerSSE } from './server-sse.js';

async function main() {
  const port = parseInt(process.env.PORT || '3000');
  const server = new MCPProcFSServerSSE(port);
  await server.start();
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
