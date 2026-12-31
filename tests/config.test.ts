import { describe, expect, test } from '@jest/globals';
import { readConfig } from '../src/config.js';
import { credentials } from './fixtures.js';

describe('configuration', () => {
  test('builds separate authentication and API URLs and uses local defaults', () => {
    expect(readConfig(credentials)).toMatchObject({
      coconut: {
        baseUrl: 'https://test-tenant.coconutcalendar.com/api/v2/',
        tokenUrl: 'https://test-tenant.coconutcalendar.com/auth/token',
      },
      transport: 'stdio',
      http: { host: '127.0.0.1', port: 3000 },
      logLevel: 'info',
    });
  });

  test('command line overrides environment transport', () => {
    const config = readConfig(
      { ...credentials, MCP_TRANSPORT: 'stdio', MCP_PORT: '4010', MCP_HOST: 'localhost' },
      ['--transport', 'http'],
    );
    expect(config.transport).toBe('http');
    expect(config.http).toEqual({ host: '127.0.0.1', port: 4010 });
    expect(readConfig({ ...credentials, MCP_TRANSPORT: 'http' }).transport).toBe('http');
    expect(() => readConfig(credentials, ['--transport', 'sse'])).toThrow('MCP_TRANSPORT');
    expect(() => readConfig(credentials, ['--unknown'])).toThrow('Usage');
  });

  test.each([
    ['COCONUT_API_KEY', ''],
    ['COCONUT_API_SECRET', ' '],
    ['COCONUT_SUBDOMAIN', ''],
    ['COCONUT_SUBDOMAIN', 'https://evil.example'],
    ['COCONUT_SUBDOMAIN', 'foo.bar'],
    ['COCONUT_SUBDOMAIN', '-tenant'],
    ['COCONUT_SUBDOMAIN', 'a'.repeat(64)],
    ['MCP_TRANSPORT', 'sse'],
    ['MCP_HOST', '0.0.0.0'],
    ['MCP_HOST', '::'],
    ['MCP_PORT', '65536'],
    ['MCP_PORT', '0'],
    ['MCP_PORT', '3.5'],
    ['LOG_LEVEL', 'trace'],
  ])('rejects invalid %s = %s', (key, value) => {
    expect(() => readConfig({ ...credentials, [key]: value })).toThrow(key);
  });
});
