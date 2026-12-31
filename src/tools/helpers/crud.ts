import { id, notify, type Shape } from '../../schemas/common.js';
import { resources, resourceType } from '../../coconut/resources/catalog.js';
import { queryShape, pageShape } from '../../coconut/query.js';
import type { CoreGroup } from '../permissions.js';
import type { ToolDefinition } from '../types.js';
import { define } from './definitions.js';

export function resourceTools(resource: CoreGroup | 'attendees'): ToolDefinition[] {
  const spec = resources[resource];
  const nested = resource === 'attendees';
  const group = nested ? 'appointments' : resource;
  const prefix = nested ? 'appointment_' : '';
  const single = prefix + spec.singular;
  const plural = prefix + resource;
  const label = single.replaceAll('_', ' ');
  const base = nested ? 'appointments/{appointmentId}/attendees' : resourceType(resource);
  const one = base + '/{id}';
  const parent: Shape = nested ? { appointmentId: id } : {};
  const target = { ...parent, id };
  const tools: ToolDefinition[] = [];
  const sendsNotifications = resource === 'appointments' || nested;
  const notice = sendsNotifications ? ' Set notify to send client or staff notifications.' : '';
  if (resource !== 'form_prefills') {
    tools.push(
      define(
        group,
        'list_' + plural,
        'read',
        `List one page of ${plural.replaceAll('_', ' ')}.${spec.dates ? ' Date ranges use inclusive From and exclusive To.' : ''}`,
        { resource, method: 'GET', path: base, list: true, paginated: true },
        { ...parent, ...queryShape(resource, true) },
      ),
      define(
        group,
        'get_' + single,
        'read',
        `Get one ${label} by ID with its detailed attributes.`,
        { resource, method: 'GET', path: one },
        { ...target, ...queryShape(resource, false) },
      ),
    );
  }
  if (spec.create) {
    const extra =
      resource === 'form_prefills'
        ? ' Returns a sensitive, expiring URL.'
        : resource === 'queue_appointments'
          ? ' Provide clientId or displayName.'
          : resource === 'appointments'
            ? ' May include attendees and their answers.'
            : resource === 'adjustments'
              ? ' Recurrence requires interval and matching days or months.'
              : '';
    tools.push(
      define(
        group,
        'create_' + single,
        'write',
        `Create a new ${label}.${extra}${notice}`,
        { resource, method: 'POST', path: base },
        { ...parent, ...spec.create },
      ),
    );
  }
  if (spec.update) {
    const warning = ['appointments', 'attendees', 'queue_appointments'].includes(resource)
      ? ' Status 4 cancels the record.'
      : resource === 'users'
        ? ' Changing roleId can grant or revoke access.'
        : '';
    tools.push(
      define(
        group,
        'update_' + single,
        'write',
        `Change an existing ${label} by ID. Supply changed fields.${warning}${notice}`,
        { resource, method: spec.patch ? 'PATCH' : 'PUT', path: one },
        { ...target, ...spec.update },
      ),
    );
  }
  if (spec.removal === 'archive') {
    tools.push(
      define(
        group,
        'list_archived_' + plural,
        'read',
        `List archived ${plural} eligible for restoration.`,
        { resource, method: 'GET', path: base + '/trash', list: true, paginated: true },
        pageShape,
      ),
      define(
        group,
        'restore_' + single,
        'write',
        `Restore an archived ${label} by ID.`,
        { resource, method: resource === 'roles' ? 'PATCH' : 'PUT', path: one + '/restore' },
        target,
      ),
    );
  }
  if (spec.removal) {
    const message =
      spec.removal === 'archive'
        ? `Archive this ${label}. It can be restored later.`
        : nested
          ? 'Remove this attendee from the appointment.'
          : `Delete this ${label} by ID.`;
    tools.push(
      define(
        group,
        spec.removal + '_' + single,
        'destructive',
        message + notice,
        { resource, method: 'DELETE', path: one },
        { ...target, ...(sendsNotifications ? { notify } : {}) },
      ),
    );
  }
  return tools;
}
