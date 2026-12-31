import { z } from 'zod';
import {
  id,
  positive,
  text,
  timestamp,
  zone,
  meeting,
  snake,
  isOrdered,
  type Values,
  type Shape,
} from '../schemas/common.js';
import { adminInclude } from '../schemas/appointments.js';
import type { CoconutRequestOptions } from './types.js';
import { resources, type Resource } from './resources/catalog.js';

export const pageShape = {
  page: positive.optional(),
  limit: positive.max(100).describe('Page size, default 25').optional(),
};
const field = text.regex(/^[a-z][A-Za-z0-9]*$/);
const sort = z
  .array(text.regex(/^-?[a-z][a-zA-Z0-9]*$/))
  .min(1)
  .describe('Column names, prefix - for descending')
  .optional();
const repeated = new Set(['status', 'supporting', 'matching', 'service']);
function multi(schema: z.ZodType) {
  return z.union([schema, z.array(schema).min(1)]);
}
const general = (schema: z.ZodType) =>
  z.union([
    multi(schema),
    z.strictObject({ notIn: z.array(schema).min(1) }),
    z.strictObject({ empty: z.literal(true) }),
  ]);
const filters: Shape = {
  clientEmail: general(z.email()),
  clientPhone: general(text),
  clientExternalId: general(text),
  externalId: general(text),
  locationId: general(id),
  staffId: general(id),
  serviceId: general(id),
  organizationId: general(id),
  includeTrashed: z.boolean(),
  confirmed: z.boolean(),
  unassigned: z.boolean(),
  group: z.boolean(),
  public: z.boolean(),
  noPrivate: z.boolean(),
  inviteOnly: z.boolean(),
  virtual: z.boolean(),
  meetingMethod: meeting,
  today: zone,
  past: zone,
  email: z.email(),
  matching: multi(text),
  service: multi(text),
  supporting: multi(text),
  type: general(z.literal([1, 2, 3])),
  between: z
    .strictObject({ start: timestamp, end: timestamp })
    .refine((v) => isOrdered(v.start, v.end)),
};
const dateComparison = z
  .strictObject({
    gt: timestamp.optional(),
    gte: timestamp.optional(),
    lt: timestamp.optional(),
    lte: timestamp.optional(),
    eq: timestamp.optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
export function queryShape(resource: Resource, list: boolean, admin = false): Shape {
  const shape: Shape = list ? { ...pageShape, sort } : {};
  if (admin) {
    shape.include = adminInclude;
    shape.fields = z
      .strictObject(
        Object.fromEntries(
          ['appointments', 'clients', 'attendees', 'services', 'users', 'organizations'].map(
            (type) => [type, z.array(field).min(1).optional()],
          ),
        ),
      )
      .optional();
    return shape;
  }
  if (resource === 'booking_shortcuts')
    shape.include = z.array(z.literal('file')).length(1).optional();
  if (resource === 'queue_appointments') shape.dateFormat = z.literal('atom').optional();
  if (list) {
    const spec = resources[resource];
    for (const key of spec.filters?.split(' ') ?? []) {
      let value = filters[key] ?? text;
      if (key === 'status')
        value = resource === 'appointments' ? multi(z.int().min(1).max(6)) : z.int().min(1).max(5);
      if (
        (resource === 'business_hours' && key === 'location') ||
        (resource === 'queue_appointments' && key === 'user')
      )
        value = general(id);
      shape[key] = value.optional();
    }
    for (const key of spec.dates?.split(' ') ?? []) {
      shape[key + 'From'] = timestamp.optional();
      shape[key + 'To'] = timestamp.optional();
      shape[key] = dateComparison.optional();
    }
  }
  return shape;
}

export function buildQuery(input: Values, paginated: boolean) {
  const query: NonNullable<CoconutRequestOptions['query']> = {};
  if (paginated) {
    query.page = Number(input.page ?? 1);
    query.limit = Number(input.limit ?? 25);
  }
  for (const [key, value] of Object.entries(input)) {
    if (key === 'page' || key === 'limit' || value === undefined) continue;
    if (key === 'sort' || key === 'include') {
      query[key] = (value as string[])
        .map((item) => (key === 'sort' ? snake(item) : item))
        .join(',');
    } else if (key === 'fields') {
      for (const [type, names] of Object.entries(value as Record<string, string[]>)) {
        query['fields[' + type + ']'] = names.map(snake).join(',');
      }
    } else if (key === 'dateFormat') query.date_format = String(value);
    else if (key.endsWith('From') || key.endsWith('To')) {
      const from = key.endsWith('From');
      const name = snake(key.slice(0, from ? -4 : -2));
      query[`filter[${name}][${from ? 'gte' : 'lt'}]`] = String(value);
    } else {
      const name = 'filter[' + snake(key) + ']';
      if (Array.isArray(value)) {
        if (repeated.has(key)) query[name + '[]'] = value.map(String);
        else query[name + '[in]'] = value.join(',');
      } else if (value && typeof value === 'object') {
        for (const [op, operand] of Object.entries(value)) {
          if (op === 'notIn') query[name + '[nin]'] = operand.join(',');
          else if (op === 'empty') query[name + '[empty]'] = '';
          else query[name + '[' + op + ']'] = String(operand);
        }
      } else query[name] = typeof value === 'boolean' ? Number(value) : String(value);
    }
  }
  return query;
}
