import { z } from 'zod';

export type Shape = Record<string, z.ZodType>;
export type Values = Record<string, unknown>;
export const text = z.string().min(1);
export const id = z.string().regex(/^\d+$/).describe('Numeric ID as a string');
export const positive = z.int().positive();
// Export a compact date-time format instead of repeating the ISO parser's regex per filter.
const iso = z.iso.datetime({ offset: true });
export const timestamp = z
  .string()
  .refine((value) => iso.safeParse(value).success, 'ISO 8601 with UTC offset')
  .meta({ format: 'date-time' });
export const time = z.iso.time({ precision: 0 }).nullable().describe('HH:mm:ss or null');
export const zone = text.refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Use an IANA time zone');
export const meeting = z
  .literal([1, 2, 3, 4])
  .describe('1 in person, 2 phone, 3 video, 4 off site');
export const visibility = z.literal([0, 1, 2]).describe('0 public, 1 private, 2 invite only');
export const notify = z
  .strictObject({ client: z.boolean().optional(), user: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, 'Choose a notification recipient')
  .optional();
export const tracked = {
  utmCampaign: text.nullish(),
  utmContent: text.nullish(),
  utmMedium: text.nullish(),
  utmSource: text.nullish(),
  utmTerm: text.nullish(),
};
export const lifecycle = {
  startedAt: timestamp.nullish(),
  servedAt: timestamp.nullish(),
  finishedAt: timestamp.nullish(),
};
export function optional(shape: Shape): Shape {
  return Object.fromEntries(
    Object.entries(shape).map(([name, schema]) => [name, schema.optional()]),
  );
}

export function snake(name: string) {
  return name.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
}
export function camel(name: string) {
  return name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}
export function isOrdered(start: unknown, end: unknown) {
  return (
    typeof start !== 'string' || typeof end !== 'string' || Date.parse(start) < Date.parse(end)
  );
}
