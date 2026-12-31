import { z } from 'zod';
import { camel, type Values } from '../../schemas/common.js';
import { CoconutError } from '../errors.js';
import { resources, resourceType, type Resource } from './catalog.js';

const identifier = z.union([z.string().min(1), z.int()]).transform(String);
const item = z.object({
  type: z.string(),
  id: identifier.optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
});
const envelope = z.object({
  data: z.union([item, z.array(item)]),
  included: z.array(item).optional(),
});

type Row = z.output<typeof item>;
const omit = new Set([
  'password',
  'passwordRef',
  'passwordHash',
  'confirmCode',
  'apiKey',
  'apiSecret',
  'token',
  'accessToken',
  'secret',
  'links',
  '__proto__',
  'constructor',
  'prototype',
]);
function normalize(values: Values): Values {
  const result: Values = {};
  for (const [raw, value] of Object.entries(values)) {
    const key = camel(raw);
    if (omit.has(key) || omit.has(raw)) continue;
    if (key.endsWith('Id') && typeof value === 'number') result[key] = String(value);
    else if (value && typeof value === 'object' && !Array.isArray(value))
      result[key] = normalize(value as Values);
    else if (Array.isArray(value))
      result[key] = value.map((v) => (v && typeof v === 'object' ? normalize(v) : v));
    else result[key] = value;
  }
  return result;
}

const readFields: Record<string, string> = {
  appointments:
    'externalId bookedThrough cancellationDetails utmCampaign utmContent utmMedium utmSource utmTerm',
  adjustments: 'rrule exdate',
  absences: 'externalId',
  booking_shortcuts: 'fileId',
  business_hours: 'locationId day',
  notification_logs:
    'organizationId messageId notifiableId notifiableType notificationId notificationType error to from subject rendered',
  users: 'name externalId visibility',
  clients: 'name externalId',
  queue_appointments: 'bookedThrough',
  attendees: 'appointmentId bookedThrough',
  roles: 'externalId description',
  answers: 'appointmentId questionId clientId value',
  organizations: 'name externalId',
  files: 'filePath',
};
const detailFields = new Map<string, Set<string>>();
for (const [key, spec] of Object.entries(resources)) {
  detailFields.set(
    key,
    new Set([
      ...spec.summary.split(' '),
      ...Object.keys(spec.create ?? {}),
      ...Object.keys(spec.update ?? {}),
      ...(readFields[key] ?? '').split(' '),
      'created',
      'updated',
      'createdAt',
      'updatedAt',
    ]),
  );
}

// Validate selected domain fields separately from the JSON:API envelope. Responses may
// have nullable attributes and sparse field sets even when writes require those fields.
const attributesSchema = z.object({
  start: z.string().nullish(),
  end: z.string().nullish(),
  status: z.int().nullish(),
  active: z.boolean().nullish(),
  name: z.string().nullish(),
  duration: z.int().nullish(),
  day: z.int().min(0).max(6).nullish(),
  meetingMethod: z.int().nullish(),
  limit: z.int().nullish(),
  meetingMethods: z.array(z.int()).nullish(),
  options: z
    .array(z.object({ text: z.string(), value: z.union([z.string(), z.number()]) }))
    .nullish(),
});

function format(row: Row, resource: string, summary: boolean, fields?: string[]) {
  const spec = Object.hasOwn(resources, resource) ? resources[resource as Resource] : undefined;
  const extra = Object.hasOwn(readFields, resource) ? readFields[resource] : undefined;
  const permitted = detailFields.get(resource) ?? new Set((extra ?? '').split(' '));
  const keys = fields ?? (summary && spec ? spec.summary.split(' ') : [...permitted]);
  const attributes = normalize(row.attributes ?? {});
  if (!attributesSchema.safeParse(attributes).success) throw new CoconutError('invalid_response');
  const out: Values = {};
  if (row.id !== undefined) out.id = row.id;
  for (const key of keys) {
    if (!permitted.has(key) || !Object.hasOwn(attributes, key)) continue;
    const value = attributes[key];
    if (key.endsWith('Id') && value !== null && typeof value !== 'string')
      throw new CoconutError('invalid_response');
    out[key] = value;
  }
  return out;
}

export interface ResultOptions {
  resource: Resource;
  list: boolean;
  idsOnly: boolean;
  admin: boolean;
  input: Values;
}
export function formatResponse(raw: unknown, options: ResultOptions) {
  const { resource, list, idsOnly, admin, input } = options;
  const parsed = envelope.safeParse(raw);
  if (!parsed.success) throw new CoconutError('invalid_response');
  const { data, included } = parsed.data;
  const rows = Array.isArray(data) ? data : [data];
  if (
    (list && !Array.isArray(data)) ||
    (!list && (rows.length !== 1 || (Array.isArray(data) && !admin)))
  )
    throw new CoconutError('invalid_response');
  const fields = input.fields as Record<string, string[]> | undefined;
  const results = rows.map((row) => {
    if (
      row.type !== resourceType(resource) ||
      (resource !== 'form_prefills' && !row.id) ||
      (!idsOnly && !row.attributes) ||
      (resource === 'form_prefills' && !z.httpUrl().safeParse(row.attributes?.url).success)
    )
      throw new CoconutError('invalid_response');
    return idsOnly ? row.id : format(row, resource, list, fields?.[resource]);
  });
  const result: Values = { data: list ? results : results[0] };
  if (included && (input.include || admin)) {
    result.included = included
      .filter((row) => row.type !== 'audits')
      .map((row) => {
        const type =
          row.type === 'service' ? 'services' : row.type === 'additionalUsers' ? 'users' : row.type;
        return { type: row.type, ...format(row, type, true, fields?.[type]) };
      });
  }
  return result;
}
