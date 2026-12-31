import { parseArgs } from 'node:util';
import { z } from 'zod';
import { coreGroups, groups, type ToolGroup } from './tools/permissions.js';

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');
const groupList = z
  .string()
  .transform((value) => (value.trim() ? value.split(',').map((key) => key.trim()) : []))
  .pipe(z.array(z.enum([...groups, '*'])))
  .transform(
    (names) =>
      new Set<ToolGroup>(names.flatMap((name) => (name === '*' ? [...coreGroups] : [name]))),
  );

const secret = z.string().refine((value) => value.trim().length > 0);
const schema = z.object({
  COCONUT_SUBDOMAIN: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i),
  COCONUT_API_KEY: secret,
  COCONUT_API_SECRET: secret,
  COCONUT_TOOL_GROUPS: groupList.prefault(''),
  COCONUT_READ_ONLY: flag.prefault('true'),
  COCONUT_ALLOW_DESTRUCTIVE: flag.prefault('false'),
  MCP_TRANSPORT: z.enum(['stdio', 'http']).default('stdio'),
  MCP_HOST: z.enum(['127.0.0.1', '::1', 'localhost']).default('127.0.0.1'),
  MCP_PORT: z
    .string()
    .regex(/^\d+$/)
    .default('3000')
    .transform(Number)
    .pipe(z.int().min(1).max(65535)),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export class ConfigError extends Error {}

export function readConfig(env: NodeJS.ProcessEnv, args: string[] = []) {
  let transport;
  try {
    transport = parseArgs({ args, options: { transport: { type: 'string' } } }).values.transport;
  } catch {
    throw new ConfigError('Usage: node dist/index.js [--transport stdio|http]');
  }

  const result = schema.safeParse({ ...env, MCP_TRANSPORT: transport ?? env.MCP_TRANSPORT });
  if (!result.success) {
    const keys = result.error.issues.map((issue) => issue.path[0]);
    throw new ConfigError(`Missing or invalid configuration: ${keys.join(', ')}`);
  }

  const config = result.data;
  const origin = `https://${config.COCONUT_SUBDOMAIN}.coconutcalendar.com`;
  return {
    tools: {
      groups: config.COCONUT_TOOL_GROUPS,
      readOnly: config.COCONUT_READ_ONLY,
      allowDestructive: config.COCONUT_ALLOW_DESTRUCTIVE,
    },
    coconut: {
      baseUrl: `${origin}/api/v2/`,
      tokenUrl: `${origin}/auth/token`,
      apiKey: config.COCONUT_API_KEY,
      apiSecret: config.COCONUT_API_SECRET,
    },
    transport: config.MCP_TRANSPORT,
    http: {
      host: config.MCP_HOST === 'localhost' ? ('127.0.0.1' as const) : config.MCP_HOST,
      port: config.MCP_PORT,
    },
    logLevel: config.LOG_LEVEL,
  };
}

export type Config = ReturnType<typeof readConfig>;
