import { McpServer } from '@modelcontextprotocol/server';
import metadata from '#metadata' with { type: 'json' };
import type { ToolRegistry } from './tools/registry.js';
import { registerTools } from './tools/index.js';

export interface ServerDependencies {
  tools: ToolRegistry;
}

export function createServer(dependencies: ServerDependencies): McpServer {
  const server = new McpServer(
    { name: metadata.name, version: metadata.version },
    { capabilities: { tools: {} } },
  );
  registerTools(server, dependencies);
  return server;
}
