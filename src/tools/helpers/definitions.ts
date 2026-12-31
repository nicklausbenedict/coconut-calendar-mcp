import { z } from 'zod';
import type { Endpoint } from '../../coconut/resources/index.js';
import type { ToolAccess, ToolGroup } from '../permissions.js';
import type { ToolDefinition } from '../types.js';
import { isOrdered, type Shape, type Values } from '../../schemas/common.js';
import { validRecurrence } from '../../schemas/scheduling.js';

const record = z.record(z.string(), z.unknown());
const pagination = z.strictObject({
  page: z.int(),
  limit: z.int(),
  count: z.int(),
  nextPage: z.int().nullable(),
  previousPage: z.int().nullable(),
});
const writeResult = z
  .strictObject({
    data: record.optional(),
    success: z.literal(true).optional(),
    id: z.string().optional(),
  })
  .refine((v) => v.success || v.data);
function output(endpoint: Endpoint) {
  if (endpoint.method !== 'GET') return writeResult;
  const row = endpoint.idsOnly ? z.string() : record;
  return z.strictObject({
    data: endpoint.list ? z.array(row) : row,
    ...(endpoint.paginated ? { pagination } : {}),
    ...(endpoint.admin || endpoint.resource === 'booking_shortcuts'
      ? { included: z.array(record).optional() }
      : {}),
  });
}

function validDateRange(v: Values) {
  for (const [key, value] of Object.entries(v)) {
    if (key.endsWith('From') || key.endsWith('To')) {
      const base = key.replace(/(From|To)$/, '');
      if (v[base] !== undefined || !isOrdered(v[base + 'From'], v[base + 'To'])) return false;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const { gt, gte, eq, lt, lte } = value as Values;
      if (
        (gt && gte) ||
        (lt && lte) ||
        (eq && (gt || gte || lt || lte)) ||
        !isOrdered(gt ?? gte, lt ?? lte)
      )
        return false;
    }
  }
  return true;
}

export function define(
  group: ToolGroup,
  name: string,
  access: ToolAccess,
  description: string,
  endpoint: Endpoint,
  shape: Shape,
): ToolDefinition {
  const schema = z.strictObject(shape);
  let inputSchema = schema;
  if (endpoint.method === 'GET') {
    inputSchema = inputSchema.refine(
      validDateRange,
      'Use ordered ranges and only one date comparison style per field',
    );
  }
  if (name.startsWith('update_')) {
    inputSchema = inputSchema.refine(
      (v) => Object.keys(v).some((key) => !['id', 'appointmentId', 'notify'].includes(key)),
      'Provide at least one change',
    );
  }
  if (shape.start && shape.end && endpoint.method !== 'GET') {
    inputSchema = inputSchema.refine(
      (v) => isOrdered(v.start, v.end) && isOrdered(v.end, v.until),
      'Check start, end and recurrence end order',
    );
  }
  if (name === 'create_adjustment')
    inputSchema = inputSchema.refine(
      validRecurrence,
      'Provide recurrence interval and the days or months required by the frequency',
    );
  if (name === 'create_queue_appointment')
    inputSchema = inputSchema.refine(
      (v) => Boolean(v.clientId || v.displayName),
      'Provide clientId or displayName',
    );
  if (name === 'create_form_prefill')
    inputSchema = inputSchema.refine(
      (v) => !(v.bookingShortcutUrl && v.redirectUrl),
      'Use only one redirect destination',
    );
  return {
    group,
    name: 'coconut_' + name,
    title: name[0]!.toUpperCase() + name.slice(1).replaceAll('_', ' '),
    description,
    access,
    endpoint,
    inputSchema,
    outputSchema: output(endpoint),
  };
}
