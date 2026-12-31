import { relationships } from '../coconut/resources/catalog.js';
import { createResourceService } from '../coconut/resources/index.js';
import type { CoconutClient } from '../coconut/types.js';
import { CoconutError } from '../coconut/errors.js';
import { camel, type Values } from '../schemas/common.js';
import { adminTools } from './admin/appointments.js';
import { resourceTools } from './helpers/crud.js';
import { relationshipTools } from './helpers/relationships.js';
import { coreGroups, isAllowed, type ToolPolicy } from './permissions.js';
import type { ToolDefinition } from './types.js';

export function indexTools(definitions: ToolDefinition[]) {
  const catalog = new Map<string, ToolDefinition>();
  for (const tool of definitions) {
    if (catalog.has(tool.name)) throw new Error('Duplicate MCP tool ' + tool.name);
    catalog.set(tool.name, tool);
  }
  return catalog;
}

export const catalog = indexTools(
  [
    ...coreGroups.flatMap(resourceTools),
    ...resourceTools('attendees'),
    ...relationships.flatMap((pair) => relationshipTools(pair)),
    ...adminTools,
  ].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
);

const messages: Record<CoconutError['code'], string> = {
  authentication: 'Check the configured Coconut credentials.',
  validation: 'Check the supplied fields.',
  forbidden: 'The requested operation is not permitted.',
  not_found: 'Check the resource ID and parent.',
  conflict: 'The record conflicts with existing data. Retrieve the latest state before retrying.',
  api: 'Coconut could not complete the operation.',
  rate_limit: 'Coconut rate limit reached.',
  timeout: 'Coconut timed out. Verify the outcome before repeating a write.',
  cancelled: 'The request was cancelled.',
  network: 'Could not reach Coconut. Verify the outcome before repeating a write.',
  invalid_response: 'Unexpected Coconut response. Verify the outcome before repeating a write.',
  invalid_request: 'Check the supplied arguments or configured reference.',
};

function failure(error: unknown, tool?: ToolDefinition) {
  const known = error instanceof CoconutError;
  const fields =
    known && tool
      ? error.fields.map(camel).filter((key) => Object.hasOwn(tool.inputSchema.shape, key))
      : [];
  const result = known
    ? {
        code: error.code,
        message: messages[error.code],
        status: error.status,
        retryAfter: error.retryAfter,
        ...(fields.length > 0 && { fields }),
      }
    : { code: 'internal', message: 'Tool execution failed.' };
  return {
    isError: true as const,
    content: [{ type: 'text' as const, text: JSON.stringify(result) }],
  };
}

export function createToolRegistry(
  policy: ToolPolicy,
  client: CoconutClient,
  env: NodeJS.ProcessEnv = process.env,
) {
  const selected = new Map([...catalog].filter(([, tool]) => isAllowed(policy, tool)));
  const execute = createResourceService(client, env);
  return {
    definitions: [...selected.values()],
    async call(name: string, input: Values, signal?: AbortSignal) {
      const tool = selected.get(name);
      if (!tool || !isAllowed(policy, tool)) return failure(new CoconutError('forbidden'));
      try {
        const parsed = tool.inputSchema.safeParse(input);
        if (!parsed.success)
          return failure(
            new CoconutError(
              'invalid_request',
              undefined,
              undefined,
              parsed.error.issues.map((issue) => String(issue.path[0])),
            ),
            tool,
          );
        const result = await execute(tool.endpoint, parsed.data, signal);
        const output = tool.outputSchema.safeParse(result);
        if (!output.success) throw new CoconutError('invalid_response');
        return {
          structuredContent: output.data,
          content: [{ type: 'text' as const, text: JSON.stringify(output.data) }],
        };
      } catch (error) {
        return failure(error, tool);
      }
    },
  };
}
export type ToolRegistry = ReturnType<typeof createToolRegistry>;
