import type { Config } from '../config.js';

export type CoconutConfig = Config['coconut'];

export interface CoconutRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | boolean | string[]>;
  onResponse?: (headers: Headers, url: URL) => void;
  body?: unknown;
  signal?: AbortSignal;
}

export interface CoconutClient {
  request<T>(path: string, options?: CoconutRequestOptions): Promise<T>;
}
