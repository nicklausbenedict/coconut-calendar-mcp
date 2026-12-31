import type { Config } from './config.js';

const levels = { debug: 0, info: 1, warn: 2, error: 3 };

export function createLogger(minimum: Config['logLevel']) {
  // Accept only operational messages. Never pass request data or raw exceptions.
  function log(level: keyof typeof levels, message: string) {
    if (levels[level] >= levels[minimum]) {
      process.stderr.write(`[${level}] ${message}\n`);
    }
  }

  return {
    debug: (message: string) => log('debug', message),
    info: (message: string) => log('info', message),
    warn: (message: string) => log('warn', message),
    error: (message: string) => log('error', message),
  };
}

export type Logger = ReturnType<typeof createLogger>;
