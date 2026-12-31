import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@jest/globals';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { credentials } from '../fixtures.js';

const entry = fileURLToPath(new URL('../../src/index.js', import.meta.url));
// Keep the repository's optional .env out of the test process.
const cwd = fileURLToPath(new URL('.', import.meta.url));

test('stdio discovers an empty tool list and logs only to stderr', async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    cwd,
    args: [entry, '--transport', 'stdio'],
    env: { ...credentials, LOG_LEVEL: 'debug', MCP_TRANSPORT: 'http' },
    stderr: 'pipe',
  });
  let logs = '';
  transport.stderr?.on('data', (data) => {
    logs += data;
  });
  const client = new Client({ name: 'stdio-test', version: '1' });
  const errors: Error[] = [];
  client.onerror = (error) => errors.push(error);
  try {
    await client.connect(transport);
    expect(client.getServerVersion()?.name).toBe('coconut-calendar-mcp');
    expect((await client.listTools()).tools).toEqual([]);
    expect(errors).toEqual([]);
    expect(logs).toContain('Starting stdio');
    expect(logs).not.toContain(credentials.COCONUT_API_SECRET);
    expect(logs).not.toContain(credentials.COCONUT_API_KEY);
  } finally {
    await client.close();
  }
});

test('bad configuration fails with a sanitized diagnostic and no stdout', () => {
  const result = spawnSync(process.execPath, [entry], {
    cwd,
    env: { ...process.env, ...credentials, COCONUT_SUBDOMAIN: 'sensitive.invalid' },
    encoding: 'utf8',
    timeout: 5000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain('COCONUT_SUBDOMAIN');
  expect(result.stderr).not.toContain('sensitive.invalid');
  expect(result.stderr).not.toContain(credentials.COCONUT_API_SECRET);
});
