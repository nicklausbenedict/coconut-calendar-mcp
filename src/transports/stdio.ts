import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer, type ServerDependencies } from '../server.js';

export function startStdio(dependencies: ServerDependencies) {
  return serveStdio(() => createServer(dependencies));
}
