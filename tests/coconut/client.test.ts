import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { createCoconutClient } from '../../src/coconut/client.js';
import { readConfig } from '../../src/config.js';
import { credentials } from '../fixtures.js';

const { coconut } = readConfig(credentials);
const tokenResponse = (token = 'test-token') =>
  Response.json({ access_token: token, token_type: 'Bearer', expires_in: 3600 });

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Coconut API requests', () => {
  test('exchanges credentials only on demand, then sends bearer-authenticated JSON', async () => {
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(Response.json({ data: [1] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = createCoconutClient(coconut, fetchFn);
    expect(fetchFn).not.toHaveBeenCalled();

    const result = await client.request('items/first item', { query: { page: 2, search: 'a&b' } });
    expect(result).toEqual({ data: [1] });
    expect(fetchFn).toHaveBeenNthCalledWith(
      1,
      coconut.tokenUrl,
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: credentials.COCONUT_API_KEY,
          api_secret: credentials.COCONUT_API_SECRET,
        }),
      }),
    );
    const [url, get] = fetchFn.mock.calls[1]!;
    expect(String(url)).toBe(coconut.baseUrl + 'items/first%20item?page=2&search=a%26b');
    expect(get).toMatchObject({
      method: 'GET',
      redirect: 'error',
      headers: { Accept: 'application/json', Authorization: 'Bearer test-token' },
    });
    expect(await client.request('items', { method: 'POST', body: { id: 1 } })).toBeUndefined();
    expect(fetchFn.mock.calls[2]?.[1]).toMatchObject({
      method: 'POST',
      body: '{"id":1}',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
    });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  test.each([
    '',
    '/items',
    '//other.example',
    'https://other.example/path',
    '../items',
    'a/../../b',
    '%2e%2e/b',
    'a\\b',
    'a?b',
    'a#b',
  ])('rejects unsafe path %s before authentication', async (path) => {
    const fetchFn = jest.fn<typeof fetch>();
    const client = createCoconutClient(coconut, fetchFn);
    await expect(client.request(path)).rejects.toMatchObject({ code: 'invalid_request' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test('shares a pending exchange and refreshes shortly before expiry', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(0);
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockImplementation(async (url) =>
        url === coconut.tokenUrl ? tokenResponse() : Response.json({}),
      );
    const client = createCoconutClient(coconut, fetchFn);
    await Promise.all([client.request('one'), client.request('two')]);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    clock.mockReturnValue(3541_000);
    await client.request('three');
    expect(fetchFn).toHaveBeenCalledTimes(5);
    expect(fetchFn.mock.calls[3]?.[0]).toBe(coconut.tokenUrl);
  });

  test('a failed exchange is discarded and its response body stays private', async () => {
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('sensitive data', { status: 403 }))
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const client = createCoconutClient(coconut, fetchFn);
    await expect(client.request('items')).rejects.toMatchObject({
      code: 'authentication',
      status: 403,
      message: 'Coconut authentication (HTTP 403)',
    });
    await expect(client.request('items')).resolves.toEqual({ ok: true });
  });

  test('rejects invalid token responses before sending a request', async () => {
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: 'bad' }));
    await expect(createCoconutClient(coconut, fetchFn).request('items')).rejects.toMatchObject({
      code: 'invalid_response',
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  test('refreshes and retries a rejected read only once', async () => {
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(tokenResponse('replacement'))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(createCoconutClient(coconut, fetchFn).request('items')).rejects.toMatchObject({
      status: 401,
    });
    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect(fetchFn.mock.calls[3]?.[1]?.headers).toMatchObject({
      Authorization: 'Bearer replacement',
    });
  });

  test('invalidates a rejected token without replaying a write', async () => {
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(tokenResponse('replacement'))
      .mockResolvedValueOnce(Response.json([]));
    const client = createCoconutClient(coconut, fetchFn);
    await expect(client.request('items', { method: 'POST' })).rejects.toMatchObject({
      status: 401,
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    await expect(client.request('items')).resolves.toEqual([]);
    expect(fetchFn.mock.calls[2]?.[0]).toBe(coconut.tokenUrl);
  });

  test.each([
    [429, 'rate_limit'],
    [500, 'api'],
    [200, 'invalid_response'],
  ] as const)('handles HTTP %i without exposing upstream content', async (status, code) => {
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        new Response('private data', { status, headers: { 'Retry-After': '59' } }),
      );
    const failure = createCoconutClient(coconut, fetchFn).request('items');
    await expect(failure).rejects.toMatchObject({
      code,
      ...(status === 429 && { retryAfter: '59' }),
    });
    await expect(failure).rejects.not.toThrow('private data');
  });

  test('cancelling a caller does not interrupt another caller sharing the exchange', async () => {
    const controller = new AbortController();
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(Response.json([]));
    const client = createCoconutClient(coconut, fetchFn);
    const cancelled = client.request('one', { signal: controller.signal });
    const other = client.request('two');
    controller.abort();
    await expect(cancelled).rejects.toMatchObject({ code: 'cancelled' });
    await expect(other).resolves.toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  test('aborts slow requests and reports a timeout', async () => {
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockImplementationOnce(
        (_, init) =>
          new Promise((_, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      );
    await expect(createCoconutClient(coconut, fetchFn, 15).request('items')).rejects.toMatchObject({
      code: 'timeout',
    });
  });

  test('does not leak upstream network exceptions', async () => {
    const fetchFn = jest.fn<typeof fetch>().mockRejectedValue(new Error('secret'));
    await expect(createCoconutClient(coconut, fetchFn).request('items')).rejects.toMatchObject({
      code: 'network',
      message: 'Coconut network',
    });
  });
});
