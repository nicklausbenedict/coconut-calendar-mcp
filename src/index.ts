import { createCoconutClient } from './coconut/client.js';
import { ConfigError, readConfig } from './config.js';
import { createLogger } from './logger.js';
import { startHttp } from './transports/http.js';
import { startStdio } from './transports/stdio.js';
import { createToolRegistry } from './tools/registry.js';

async function main() {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const config = readConfig(process.env, process.argv.slice(2));
  const logger = createLogger(config.logLevel);
  const coconut = createCoconutClient(config.coconut);
  const dependencies = { tools: createToolRegistry(config.tools, coconut) };
  logger.debug(`Starting ${config.transport} transport`);

  const handle =
    config.transport === 'http'
      ? await startHttp(dependencies, config.http, logger)
      : startStdio(dependencies);

  function shutdown() {
    process.off('SIGINT', shutdown);
    process.off('SIGTERM', shutdown);
    logger.debug('Shutting down');
    void handle.close().catch(() => {
      logger.error('Shutdown failed');
      process.exitCode = 1;
    });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  const message =
    error instanceof ConfigError
      ? error.message
      : (error as NodeJS.ErrnoException)?.code === 'EADDRINUSE'
        ? 'HTTP port already in use'
        : 'Server startup failed';
  createLogger('error').error(message);
  process.exitCode = 1;
});
