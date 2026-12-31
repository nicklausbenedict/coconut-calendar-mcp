import { z } from 'zod';
import type { CoreGroup } from '../../tools/permissions.js';
import {
  appointmentCreate,
  appointmentUpdate,
  attendeeCreate,
  attendeeUpdate,
  queueCreate,
} from '../../schemas/appointments.js';
import {
  adjustment,
  adjustmentUpdate,
  absence,
  block,
  shortcut,
  businessHours,
  workingHours,
} from '../../schemas/scheduling.js';
import {
  category,
  client,
  location,
  prefill,
  question,
  service,
  user,
} from '../../schemas/directory.js';
import { optional, type Shape } from '../../schemas/common.js';

export type Resource = CoreGroup | 'attendees' | 'assignments';
interface Contract {
  singular: string;
  summary: string;
  create?: Shape;
  update?: Shape;
  patch?: boolean;
  removal?: 'delete' | 'archive' | 'remove';
  filters?: string;
  dates?: string;
}

// Field names here are the public camelCase input/output names.
export const resources: Record<Resource, Contract> = {
  absences: {
    singular: 'absence',
    summary: 'locationId staffId title type start end',
    create: absence,
    update: optional(absence),
    removal: 'delete',
    filters: 'externalId locationId staffId today unassigned',
    dates: 'end endUtc start created updated',
  },
  adjustments: {
    singular: 'adjustment',
    summary: 'locationId staffId type unavailable start end frequency',
    create: adjustment,
    update: adjustmentUpdate,
    patch: true,
    removal: 'delete',
    filters: 'between locationId type user',
    dates: 'end start created updated',
  },
  appointments: {
    singular: 'appointment',
    summary: 'locationId staffId serviceId status start end meetingMethod',
    create: appointmentCreate,
    update: appointmentUpdate,
    removal: 'delete',
    filters:
      'clientEmail clientExternalId clientPhone confirmed externalId locationId serviceId staffId status today unassigned',
    dates: 'end endUtc start startUtc created updated startedAt servedAt finishedAt',
  },
  availability_blocks: {
    singular: 'availability_block',
    summary: 'locationId limit start end',
    create: block,
    update: optional(block),
    patch: true,
    removal: 'delete',
    filters: 'locationId',
    dates: 'end start',
  },
  booking_shortcuts: {
    singular: 'booking_shortcut',
    summary: 'name pathname locationId serviceId staffId',
    create: shortcut,
    update: optional(shortcut),
    removal: 'delete',
  },
  business_hours: {
    singular: 'business_hour',
    summary: 'locationId day open closed',
    update: businessHours,
    patch: true,
    filters: 'location',
  },
  categories: {
    singular: 'category',
    summary: 'name externalId sortOrder',
    create: category,
    update: optional(category),
    removal: 'delete',
    filters: 'name user',
    dates: 'created updated',
  },
  clients: {
    singular: 'client',
    summary: 'name firstName lastName externalId active',
    create: client,
    update: optional(client),
    removal: 'archive',
    filters: 'email externalId includeTrashed',
    dates: 'created updated',
  },
  form_prefills: { singular: 'form_prefill', summary: 'url', create: prefill },
  locations: {
    singular: 'location',
    summary: 'name address city provState country timezone active',
    create: location,
    update: optional(location),
    removal: 'archive',
    filters:
      'city country externalId inviteOnly location noPrivate province public state supporting virtual',
  },
  notification_logs: {
    singular: 'notification_log',
    summary: 'notificationType channel sentAt failedAt deliveredAt',
    filters: 'organizationId',
    dates: 'created',
  },
  questions: {
    singular: 'question',
    summary: 'label type required private sortOrder',
    create: question,
    update: optional(question),
    removal: 'delete',
    filters: 'matching service',
  },
  queue_appointments: {
    singular: 'queue_appointment',
    summary: 'locationId staffId serviceId clientId status startedAt servedAt finishedAt',
    create: queueCreate,
    update: optional(queueCreate),
    removal: 'delete',
    filters: 'location serviceId user status today past',
    dates: 'created updated startedAt servedAt finishedAt',
  },
  roles: { singular: 'role', summary: 'name active defaultRoleId', removal: 'archive' },
  services: {
    singular: 'service',
    summary: 'name duration bufferPost price active groupService',
    create: service,
    update: optional(service),
    removal: 'archive',
    filters: 'category externalId group inviteOnly meetingMethod noPrivate public supporting',
  },
  users: {
    singular: 'user',
    summary: 'name firstName lastName jobTitle timezone active',
    create: user,
    update: { ...optional(user), canAccessEnterprise: z.boolean().optional() },
    removal: 'archive',
    filters:
      'email externalId includeTrashed inviteOnly meetingMethod noPrivate province public state user username',
    dates: 'created updated',
  },
  working_hours: {
    singular: 'working_hour',
    summary: 'locationId staffId day open closed',
    create: workingHours,
    update: { ...workingHours, ...businessHours },
    patch: true,
    removal: 'delete',
    filters: 'location user',
  },
  attendees: {
    singular: 'attendee',
    summary: 'clientId bookerId walkIn status',
    create: attendeeCreate,
    update: attendeeUpdate,
    removal: 'remove',
  },
  assignments: { singular: 'assignment', summary: 'serviceId locationId staffId' },
};

export const relationships = [
  ['availability_blocks', 'services'],
  ['categories', 'clients'],
  ['categories', 'locations'],
  ['categories', 'services'],
  ['categories', 'users'],
  ['questions', 'services'],
  ['users', 'assignments'],
  ['users', 'locations'],
  ['users', 'roles'],
  ['locations', 'users'],
  ['roles', 'users'],
] as const;

export function resourceType(resource: Resource) {
  return resource.replaceAll('_', '-');
}
