import { createTokenProvider } from './auth.js';
import { CoconutError } from './errors.js';
import { createJsonRequest } from './http.js';
import type { CoconutClient, CoconutConfig, CoconutRequestOptions } from './types.js';

function requestUrl(base: string, path: string, query: CoconutRequestOptions['query']) {
  // Accept unescaped path segments only. Query parameters are encoded separately.
  const segments = path.split('/');
  if (
    segments.some(
      (segment) => !segment || segment === '.' || segment === '..' || /[\\%:?#]/.test(segment),
    )
  ) {
    throw new CoconutError('invalid_request');
  }
  const url = new URL(segments.map(encodeURIComponent).join('/'), base);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, item);
    } else url.searchParams.set(key, String(value));
  }
  return url;
}

export function createCoconutClient(
  config: CoconutConfig,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 30_000,
): CoconutClient {
  const requestJson = createJsonRequest(fetchFn, timeoutMs);
  const tokens = createTokenProvider(config, requestJson);

  return {
    async request<T>(path: string, options: CoconutRequestOptions = {}): Promise<T> {
      const url = requestUrl(config.baseUrl, path, options.query);
      const { method = 'GET', signal } = options;
      const body = options.body === undefined ? undefined : JSON.stringify(options.body);
      if (method === 'GET' && body !== undefined) throw new CoconutError('invalid_request');

      for (let attempt = 0; ; attempt++) {
        const token = await tokens.get(signal);
        try {
          return (await requestJson(
            url,
            {
              method,
              signal: signal ?? null,
              headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${token.value}`,
                ...(body !== undefined && { 'Content-Type': 'application/json' }),
              },
              ...(body !== undefined && { body }),
            },
            false,
            (headers) => options.onResponse?.(headers, url),
          )) as T;
        } catch (error) {
          if (!(error instanceof CoconutError) || error.status !== 401) throw error;
          tokens.invalidate(token);
          if (method !== 'GET' || attempt > 0) throw error;
        }
      }
    },
  };
}
