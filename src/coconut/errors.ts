export type CoconutErrorCode =
  | 'authentication'
  | 'api'
  | 'validation'
  | 'not_found'
  | 'conflict'
  | 'forbidden'
  | 'rate_limit'
  | 'timeout'
  | 'cancelled'
  | 'network'
  | 'invalid_response'
  | 'invalid_request';

export class CoconutError extends Error {
  constructor(
    readonly code: CoconutErrorCode,
    readonly status?: number,
    readonly retryAfter?: string,
    readonly fields: string[] = [],
  ) {
    super(`Coconut ${code}${status ? ` (HTTP ${status})` : ''}`);
    this.name = 'CoconutError';
  }
}

const codes: Record<number, CoconutErrorCode> = {
  400: 'validation',
  401: 'authentication',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  422: 'validation',
  429: 'rate_limit',
};

export async function checkResponse(response: Response, authenticating = false): Promise<void> {
  if (response.ok) return;

  const code =
    authenticating && response.status !== 429
      ? 'authentication'
      : (codes[response.status] ?? 'api');
  const fields: string[] = [];
  if (code === 'validation') {
    // Keep only candidate field names. The tool will intersect them with its schema.
    const body = await response.json().catch(() => null);
    const errors = body && typeof body === 'object' && 'errors' in body ? body.errors : undefined;
    if (Array.isArray(errors)) {
      for (const error of errors) {
        const pointer = error?.source?.pointer;
        if (typeof pointer === 'string') fields.push(pointer.split('/').at(-1) ?? '');
      }
    } else if (errors && typeof errors === 'object') {
      for (const key of Object.keys(errors)) fields.push(key.split('.').at(-1) ?? '');
    }
  } else {
    void response.body?.cancel().catch(() => {});
  }
  const retry = response.headers.get('retry-after');
  throw new CoconutError(
    code,
    response.status,
    retry && /^\d{1,9}$/.test(retry) ? retry : undefined,
    fields,
  );
}
