import type { CoconutClient, CoconutRequestOptions } from '../types.js';
import { CoconutError } from '../errors.js';
import { navigation } from '../pagination.js';
import { buildQuery } from '../query.js';
import type { Values } from '../../schemas/common.js';
import { writeBody, relationshipBody } from './request.js';
import { formatResponse } from './response.js';
import type { Resource } from './catalog.js';

export interface Endpoint {
  resource: Resource;
  method: NonNullable<CoconutRequestOptions['method']>;
  path: string;
  list?: boolean;
  idsOnly?: boolean;
  paginated?: boolean;
  admin?: boolean;
  relationship?: boolean;
}

export function createResourceService(client: CoconutClient, env: NodeJS.ProcessEnv = process.env) {
  return async function execute(
    endpoint: Endpoint,
    input: Values,
    signal?: AbortSignal,
  ): Promise<Values> {
    const {
      method,
      resource,
      list = false,
      idsOnly = false,
      admin = false,
      paginated = false,
    } = endpoint;
    const params = { ...input };
    const path = endpoint.path.replace(/\{(\w+)\}/g, (_, key: string) => {
      const value = params[key];
      delete params[key];
      if (typeof value !== 'string' || value.includes('/'))
        throw new CoconutError('invalid_request');
      return value;
    });
    const options: CoconutRequestOptions = { method, signal };
    let pages: ReturnType<typeof navigation> = { nextPage: null, previousPage: null };
    if (method === 'GET') {
      options.query = buildQuery(params, paginated);
      if (paginated)
        options.onResponse = (headers, url) => {
          pages = navigation(headers, url);
        };
    } else if (endpoint.relationship) {
      options.body = relationshipBody(resource, params);
    } else if (method === 'DELETE') {
      if (input.notify) options.body = { meta: { notify: input.notify } };
    } else if (!path.endsWith('/restore')) {
      const values = method === 'PUT' || method === 'PATCH' ? { ...params, id: input.id } : input;
      options.body = writeBody(resource, values, env);
    }
    const raw = await client.request<unknown>(path, options);
    if (raw === undefined) {
      if (method === 'GET') throw new CoconutError('invalid_response');
      return { success: true, ...(input.id ? { id: input.id } : {}) };
    }
    const result = formatResponse(raw, { resource, list, idsOnly, admin, input });
    if (paginated && Array.isArray(result.data)) {
      result.pagination = {
        page: options.query?.page,
        limit: options.query?.limit,
        count: result.data.length,
        ...pages,
      };
    }
    return result;
  };
}

export type ResourceService = ReturnType<typeof createResourceService>;
