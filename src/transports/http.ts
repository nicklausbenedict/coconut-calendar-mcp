import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
import {
  localhostHostValidation,
  localhostOriginValidation,
  toNodeHandler,
} from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { Config } from '../config.js';
import type { Logger } from '../logger.js';
import { createServer, type ServerDependencies } from '../server.js';

export async function startHttp(
  dependencies: ServerDependencies,
  { host, port }: Config['http'],
  logger: Logger,
) {
  const handler = createMcpHandler(() => createServer(dependencies));
  const handleMcp = toNodeHandler(handler);
  const validateHost = localhostHostValidation();
  const validateOrigin = localhostOriginValidation();

  const server = createHttpServer((req, res) => {
    if (!validateHost(req, res) || !validateOrigin(req, res)) return;

    const path = req.url?.split('?', 1)[0];
    if (path === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"ok"}');
      return;
    }
    if (path !== '/mcp') {
      res.writeHead(404).end();
      return;
    }

    void handleMcp(req, res).catch(() => {
      logger.error('MCP request failed');
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });

  server.listen(port, host);
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing HTTP address');
  const origin = `http://${host === '::1' ? '[::1]' : host}:${address.port}`;
  logger.info(`Listening at ${origin}/mcp`);

  return {
    origin,
    async close() {
      await Promise.all([server[Symbol.asyncDispose](), handler.close()]);
    },
  };
}
