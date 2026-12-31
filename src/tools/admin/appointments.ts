import { z } from 'zod';
import { queryShape } from '../../coconut/query.js';
import { id } from '../../schemas/common.js';
import { define } from '../helpers/definitions.js';

const group = 'admin_appointments';
const base = { resource: 'appointments', admin: true, method: 'GET' } as const;
const selection = queryShape('appointments', false, true);

// Coconut's Admin reference defines the collection with /admin and the lookups without it.
export const adminTools = [
  define(
    group,
    'list_admin_appointments',
    'read',
    'List administrative appointment information with optional includes and field selection.',
    { ...base, path: 'admin/appointments', list: true, paginated: true },
    queryShape('appointments', true, true),
  ),
  define(
    group,
    'get_admin_appointment',
    'read',
    'Get one appointment by ID with administrative field and relationship selection.',
    { ...base, path: 'appointments/{id}' },
    { id, ...selection },
  ),
  define(
    group,
    'list_admin_appointments_by_staff_email',
    'read',
    'Look up appointments by the staff member’s email address.',
    { ...base, path: 'appointments/{staffEmail}', list: true },
    { staffEmail: z.email(), ...selection },
  ),
];
