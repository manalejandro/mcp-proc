#!/bin/bash
set -e

echo "🔨 Building MCP ProcFS Server..."

# Clean previous build
rm -rf dist/

# Compile TypeScript
tsc

# Make CLI files executable
chmod +x dist/cli.js
chmod +x dist/cli-sse.js

echo "✅ Build complete!"
echo "Output: dist/"
