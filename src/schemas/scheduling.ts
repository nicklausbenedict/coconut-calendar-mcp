import { z } from 'zod';
import { id, text, timestamp, time, positive, optional, isOrdered, type Values } from './common.js';

const period = { locationId: id, start: timestamp, end: timestamp };
export const absence = {
  ...period,
  staffId: id,
  title: text.optional(),
  type: z.literal([1, 3, 4, 5]).describe('1 personal, 3 sick, 4 vacation, 5 external').optional(),
  notes: z.string().optional(),
};
export const block = { ...period, limit: positive.max(50) };
export const businessHours = { open: time.optional(), closed: time.optional() };
export const workingHours = {
  locationId: id,
  staffId: id,
  day: z.int().min(0).max(6).describe('Sunday is 0'),
  open: time,
  closed: time,
};
const adjustmentFields = {
  ...period,
  staffId: id.nullish(),
  unavailable: z.boolean(),
  type: z.literal([1, 2, 3]).describe('1 staff, 2 location, 3 holiday').optional(),
  externalId: text.nullish(),
  until: timestamp.nullish(),
  interval: positive.nullish(),
};
export const adjustmentUpdate = { ...optional(adjustmentFields), unavailable: z.boolean() };
export const adjustment = {
  ...adjustmentFields,
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']).nullish(),
  byMonth: z.array(positive.max(12)).min(1).nullish(),
  byWeekDay: z
    .array(z.enum(['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']))
    .min(1)
    .refine((a) => new Set(a).size === a.length)
    .nullish(),
  byMonthDay: z.array(positive.max(31)).min(1).nullish(),
};
export function validRecurrence(v: Values) {
  if (!v.frequency) return !(v.byWeekDay || v.byMonth || v.byMonthDay);
  if (!v.interval) return false;
  switch (v.frequency) {
    case 'WEEKLY':
      return Boolean(v.byWeekDay);
    case 'MONTHLY':
      return Boolean(v.byMonthDay);
    case 'YEARLY':
      return Boolean(v.byMonthDay && v.byMonth);
    default:
      return true;
  }
}

export const shortcut = {
  name: text,
  userId: id,
  pathname: text.optional(),
  language: z.enum(['en', 'fr', 'es', 'ko', 'pl', 'pt', 'ru', 'zh']).nullish(),
  meetingMethod: z.literal([1, 2, 3]).nullish(),
  locationId: id.nullish(),
  locationCategoryId: id.nullish(),
  serviceId: id.nullish(),
  serviceCategoryId: id.nullish(),
  staffId: id.nullish(),
  staffCategoryId: id.nullish(),
  notes: z.string().optional(),
  settings: z
    .strictObject({
      bookingWindowStart: timestamp.optional(),
      bookingWindowEnd: timestamp.optional(),
      inviteOnlyResources: z.boolean().optional(),
      preferredLocation: z.boolean().optional(),
      preferredStaff: z.boolean().optional(),
      sort: text.nullish(),
    })
    .refine(
      (v) => Object.keys(v).length > 0 && isOrdered(v.bookingWindowStart, v.bookingWindowEnd),
      'Provide settings with an ordered booking window',
    )
    .optional(),
};
