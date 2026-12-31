import { z } from 'zod';
import {
  id,
  text,
  timestamp,
  time,
  positive,
  zone,
  visibility,
  meeting,
  optional,
  type Shape,
} from './common.js';

const name = { firstName: text, lastName: text };
const contact = { email: z.email().nullish(), cellPhone: text.nullish() };
const address = {
  address: text,
  city: text,
  provState: text.optional(),
  country: z.string().length(2),
};
const sortOrder = z.int().optional();
const active = z.boolean().optional();
const externalId = text.nullish();
const display = {
  active,
  sortOrder,
  visibility: visibility.optional(),
  backendOnly: z.boolean().optional(),
};

export const client = {
  ...name,
  ...contact,
  ...optional(address),
  active,
  zipPostal: text.optional(),
  timezone: zone.optional(),
  phone: text.optional(),
  workPhone: text.optional(),
  notes: z.string().optional(),
  lang: text.optional(),
  receiveSms: z.boolean().optional(),
};

const hours: Shape = {};
for (const day of ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']) {
  hours[day + 'Open'] = time.optional();
  hours[day + 'Closed'] = time.optional();
}
export const location = {
  name: text,
  ...address,
  postalZip: text.optional(),
  timezone: zone,
  externalId,
  ...display,
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  phone: text.optional(),
  phoneExt: z.int().nullish(),
  ...hours,
};

export const category = { name: z.string().min(2), externalId, sortOrder };
export const question = {
  label: text,
  type: z
    .literal([1, 2, 3, 4, 5])
    .describe('1 text, 2 select, 3 checkbox, 4 radio, 5 text area')
    .optional(),
  required: z.boolean().optional(),
  private: z.boolean().optional(),
  placeholder: text.optional(),
  options: z.array(z.strictObject({ value: z.union([z.int(), text]), text })).optional(),
  sortOrder,
};
export const service = {
  name: text,
  duration: positive.describe('Service length in minutes'),
  externalId,
  ...display,
  bufferPost: z.int().nonnegative().optional(),
  price: z.number().nonnegative().optional(),
  description: z.string().optional(),
  instructions: z.string().optional(),
  groupService: z.boolean().optional(),
  staggerStart: z.boolean().optional(),
  destination: z.literal([0, 1, 2]).optional(),
  colour: z
    .string()
    .regex(/^#[a-f\d]{6}$/i)
    .nullish(),
  displayInLobby: z.boolean().optional(),
};

export const user = {
  ...name,
  ...contact,
  username: text,
  passwordRef: z
    .string()
    .regex(/^[A-Z0-9_]+$/)
    .describe('Operator-configured password alias only. Never send a password.')
    .optional(),
  active,
  sortOrder,
  backendOnly: z.boolean().optional(),
  jobTitle: text.optional(),
  timezone: zone.optional(),
  meetingMethods: z.array(meeting).optional(),
  bcc: text.optional(),
  showMessage: z.boolean().optional(),
  showHelp: z.boolean().optional(),
  adminShowMessage: z.boolean().optional(),
  dailyLimit: z.int().nonnegative().nullish(),
  roleId: z.enum(['5', '7', '10', '13', '15', '20', '30']).optional(),
  lang: text.optional(),
  spokenLanguages: z
    .array(z.string().regex(/^[a-z]{2}$/))
    .min(1)
    .optional(),
  videoIntegrationProvider: z.literal([1, 2, 3, 4]).nullish(),
  groupId: id.nullish(),
};
export const prefill = {
  ...optional(name),
  ...contact,
  homePhone: text.optional(),
  externalId,
  bookingShortcutUrl: z.httpUrl().optional(),
  redirectUrl: z.httpUrl().optional(),
  expiresAt: timestamp
    .refine((v) => Date.parse(v) > Date.now(), 'Expiration must be in the future')
    .optional(),
};
