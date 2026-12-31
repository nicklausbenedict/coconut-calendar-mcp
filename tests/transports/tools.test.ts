import { fileURLToPath } from 'node:url';
import { expect, test, jest } from '@jest/globals';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { startHttp } from '../../src/transports/http.js';
import { readConfig } from '../../src/config.js';
import { createLogger } from '../../src/logger.js';
import { createCoconutClient } from '../../src/coconut/client.js';
import { createToolRegistry } from '../../src/tools/registry.js';
import { credentials } from '../fixtures.js';

test.each([
  ['appointments', 'true', 'false', 4],
  ['*,admin_appointments', 'false', 'true', 146],
] as const)(
  'HTTP and stdio expose the same %s tools and handle calls',
  async (groups, readOnly, allow, count) => {
    const env = {
      ...credentials,
      COCONUT_TOOL_GROUPS: groups,
      COCONUT_READ_ONLY: readOnly,
      COCONUT_ALLOW_DESTRUCTIVE: allow,
    };
    const config = readConfig(env);
    const outbound = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ access_token: 'test', token_type: 'Bearer', expires_in: 120 }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: { type: 'appointments', id: '8', attributes: { service_id: 2 } } }),
      );
    const tools = createToolRegistry(config.tools, createCoconutClient(config.coconut, outbound));
    const http = await startHttp({ tools }, { host: '127.0.0.1', port: 0 }, createLogger('error'));
    const stdio = new StdioClientTransport({
      command: process.execPath,
      env,
      cwd: fileURLToPath(new URL('.', import.meta.url)),
      args: [
        '--import',
        new URL('./mock-fetch.js', import.meta.url).href,
        fileURLToPath(new URL('../../src/index.js', import.meta.url)),
        '--transport',
        'stdio',
      ],
    });
    const clients = [
      new Client({ name: 'http', version: '1' }, { versionNegotiation: { mode: 'auto' } }),
      new Client({ name: 'stdio', version: '1' }),
    ];
    try {
      await Promise.all([
        clients[0]!.connect(new StreamableHTTPClientTransport(new URL('/mcp', http.origin))),
        clients[1]!.connect(stdio),
      ]);
      const [a, b] = await Promise.all(
        clients.map(async (client) => (await client.listTools()).tools),
      );
      expect(a).toHaveLength(count);
      expect(a).toEqual(b);
      expect(a?.find((t) => t.name === 'coconut_get_appointment')?.annotations?.readOnlyHint).toBe(
        true,
      );
      if (count === 146)
        expect(
          a?.find((t) => t.name === 'coconut_archive_user')?.annotations?.destructiveHint,
        ).toBe(true);
      expect(outbound).not.toHaveBeenCalled();
      for (const client of clients) {
        const response = await client.callTool({
          name: 'coconut_get_appointment',
          arguments: { id: '8' },
        });
        expect(response.structuredContent).toEqual({ data: { id: '8', serviceId: '2' } });
        if (count === 4) {
          const denied = await client
            .callTool({ name: 'coconut_delete_appointment', arguments: { id: '8' } })
            .catch(() => ({ isError: true }));
          expect(denied.isError).toBe(true);
        }
      }
      expect(outbound).toHaveBeenCalledTimes(2);
    } finally {
      await Promise.all(clients.map((client) => client.close()));
      await http.close();
    }
  },
  20000,
);
