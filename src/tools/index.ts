import type { McpServer } from '@modelcontextprotocol/server';
import type { ServerDependencies } from '../server.js';

export function registerTools(server: McpServer, { tools }: ServerDependencies): void {
  for (const {
    name,
    title,
    description,
    inputSchema,
    outputSchema,
    access,
    endpoint,
  } of tools.definitions) {
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema,
        outputSchema,
        annotations: {
          readOnlyHint: access === 'read',
          destructiveHint: access === 'destructive',
          idempotentHint:
            access === 'read' || (endpoint.method === 'PATCH' && endpoint.relationship === true),
          openWorldHint: true,
        },
      },
      (args, ctx) => tools.call(name, args, ctx.mcpReq.signal),
    );
  }
}
