import { z } from 'zod';
import {
  id,
  text,
  positive,
  timestamp,
  meeting,
  notify,
  tracked,
  lifecycle,
  optional,
} from './common.js';

const amount = z.string().nullable().optional();
const confirmation = z.string().length(16);
const answer = z.strictObject({ questionId: id, value: z.string().optional() });
const changedAnswer = z.strictObject({ id, value: z.string(), questionId: id.optional() });
const attendeeFields = {
  walkIn: z.boolean().optional(),
  price: amount,
  tip: amount,
  notes: z.string().optional(),
  ...tracked,
};
const participant = {
  clientId: id,
  bookerId: id.optional(),
  confirmCode: confirmation,
  ...attendeeFields,
  answers: z.array(answer).min(1).optional(),
};
const attendee = {
  ...participant,
  confirmCode: confirmation.optional(),
  status: z.literal([1, 2, 3, 4]).optional(),
  notify,
};
export const attendeeCreate = attendee;
export const attendeeUpdate = {
  ...optional(attendee),
  answers: z.array(changedAnswer).min(1).optional(),
};

const schedule = {
  locationId: id,
  serviceId: id,
  staffId: id.nullish(),
  meetingLink: z.url().nullish(),
};
const appointment = {
  ...schedule,
  bookerId: id.optional(),
  status: z
    .literal([1, 2, 3, 4, 5, 6])
    .describe('1 confirmed, 2 complete, 3 no show, 4 cancelled, 5 in progress, 6 served')
    .optional(),
  type: z.literal([0, 2]).describe('0 individual, 2 group').optional(),
  meetingMethod: meeting.optional(),
  limit: positive.optional(),
  notes: z.string().optional(),
  start: timestamp,
  end: timestamp,
  notify,
};
export const appointmentCreate = {
  ...appointment,
  attendees: z.array(z.strictObject(participant)).min(1).optional(),
};
const editParticipant = z
  .strictObject({
    id,
    ...attendeeFields,
    answers: z
      .array(changedAnswer.omit({ questionId: true }))
      .min(1)
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 1, 'Provide an attendee change');
export const appointmentUpdate = {
  ...optional(appointment),
  ...lifecycle,
  attendees: z.array(editParticipant).min(1).optional(),
};

export const queueCreate = {
  ...schedule,
  clientId: id.optional(),
  displayName: text.optional(),
  status: z
    .literal([1, 2, 3, 4, 5])
    .describe('1 confirmed, 2 complete, 3 no show, 4 cancelled, 5 in progress')
    .optional(),
  meetingMethod: z.literal([1, 2]).optional(),
  meetingLinkId: id.nullish(),
  cellPhone: text.nullish(),
  email: z.email().nullish(),
  ...lifecycle,
  fulfillmentMethod: z.literal([1, 2]).optional(),
  carDetails: text.optional(),
  ...tracked,
};
export const adminInclude = z
  .array(
    z.enum([
      'attendees',
      'service.organization',
      'user.organizations',
      'additionalUsers.organizations',
    ]),
  )
  .min(1)
  .optional();
