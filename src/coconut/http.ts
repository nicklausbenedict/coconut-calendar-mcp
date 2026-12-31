import { checkResponse, CoconutError } from './errors.js';

export function createJsonRequest(fetchFn: typeof fetch, timeoutMs: number) {
  return async (
    url: string | URL,
    init: RequestInit,
    authenticating = false,
    onResponse?: (headers: Headers) => void,
  ): Promise<unknown> => {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;

    let response: Response;
    let body: string;
    try {
      // Never follow redirects with credentials or a request body.
      response = await fetchFn(url, { ...init, signal, redirect: 'error' });
      await checkResponse(response, authenticating);
      onResponse?.(response.headers);
      if (response.status === 204) return undefined;
      body = await response.text();
    } catch (error) {
      if (error instanceof CoconutError) throw error;
      if (signal.aborted) throw new CoconutError(timeout.aborted ? 'timeout' : 'cancelled');
      throw new CoconutError('network');
    }
    try {
      return JSON.parse(body);
    } catch {
      throw new CoconutError('invalid_response', response.status);
    }
  };
}

export type JsonRequest = ReturnType<typeof createJsonRequest>;
