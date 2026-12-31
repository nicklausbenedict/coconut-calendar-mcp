import { z } from 'zod';
import { CoconutError } from './errors.js';
import type { JsonRequest } from './http.js';
import type { CoconutConfig } from './types.js';

const tokenSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.literal('Bearer'),
  expires_in: z.number().positive(),
});

interface Token {
  value: string;
  refreshAt: number;
}

export function createTokenProvider(config: CoconutConfig, request: JsonRequest) {
  let cached: Token | undefined;
  let pending: Promise<Token> | undefined;

  async function exchange(): Promise<Token> {
    const data = await request(
      config.tokenUrl,
      {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: config.apiKey, api_secret: config.apiSecret }),
      },
      true,
    );

    const parsed = tokenSchema.safeParse(data);
    if (!parsed.success) throw new CoconutError('invalid_response');

    const lifetime = parsed.data.expires_in * 1000;
    cached = {
      value: parsed.data.access_token,
      refreshAt: Date.now() + lifetime - Math.min(60_000, lifetime * 0.1),
    };
    return cached;
  }

  return {
    async get(signal?: AbortSignal): Promise<Token> {
      if (signal?.aborted) throw new CoconutError('cancelled');
      if (cached && cached.refreshAt > Date.now()) return cached;

      pending ??= exchange().finally(() => {
        pending = undefined;
      });
      if (!signal) return pending;

      // Cancelling one caller must leave a shared exchange running for other callers.
      const cancelled = Promise.withResolvers<never>();
      const onAbort = () => cancelled.reject(new CoconutError('cancelled'));
      signal.addEventListener('abort', onAbort, { once: true });
      try {
        return await Promise.race([pending, cancelled.promise]);
      } finally {
        signal.removeEventListener('abort', onAbort);
      }
    },
    invalidate(token: Token) {
      if (cached === token) cached = undefined;
    },
  };
}
