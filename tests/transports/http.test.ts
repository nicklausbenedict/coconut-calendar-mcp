import { get } from 'node:http';
import { afterAll, beforeAll, expect, jest, test } from '@jest/globals';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createCoconutClient } from '../../src/coconut/client.js';
import { readConfig } from '../../src/config.js';
import { createLogger } from '../../src/logger.js';
import { startHttp } from '../../src/transports/http.js';
import { credentials } from '../fixtures.js';
import { createToolRegistry } from '../../src/tools/registry.js';

const outbound = jest.fn<typeof fetch>();
let server: Awaited<ReturnType<typeof startHttp>>;

beforeAll(async () => {
  const config = readConfig(credentials);
  server = await startHttp(
    { tools: createToolRegistry(config.tools, createCoconutClient(config.coconut, outbound)) },
    { host: '127.0.0.1', port: 0 },
    createLogger('error'),
  );
});

afterAll(async () => {
  await server.close();
  expect(outbound).not.toHaveBeenCalled();
});

test('serves health locally and returns 404 for unrelated routes', async () => {
  const response = await fetch(server.origin + '/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
  expect((await fetch(server.origin + '/other')).status).toBe(404);
});

test('rejects non-local Host and Origin headers', async () => {
  const status = await new Promise<number | undefined>((resolve, reject) => {
    get(server.origin + '/mcp', { headers: { host: 'untrusted.example' } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject);
  });
  expect(status).toBe(403);
  const response = await fetch(server.origin + '/mcp', {
    headers: { Origin: 'https://untrusted.example' },
  });
  expect(response.status).toBe(403);
});

test('independent HTTP clients discover no tools and receive no session identifiers', async () => {
  await Promise.all(
    (['legacy', 'auto'] as const).map(async (mode) => {
      const client = new Client(
        { name: 'http-test', version: '1' },
        { versionNegotiation: { mode } },
      );
      const transport = new StreamableHTTPClientTransport(new URL('/mcp', server.origin));
      try {
        await client.connect(transport);
        expect(client.getProtocolEra()).toBe(mode === 'auto' ? 'modern' : 'legacy');
        expect((await client.listTools()).tools).toEqual([]);
        expect(transport.sessionId).toBeUndefined();
      } finally {
        await client.close();
      }
    }),
  );
});
