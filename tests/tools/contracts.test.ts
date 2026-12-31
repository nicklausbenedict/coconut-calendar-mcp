import { expect, jest, test } from '@jest/globals';
import { catalog, createToolRegistry } from '../../src/tools/registry.js';
import { groups } from '../../src/tools/permissions.js';
import { createCoconutClient } from '../../src/coconut/client.js';
import { readConfig } from '../../src/config.js';
import { credentials } from '../fixtures.js';

type Input = Record<string, unknown>;
type Fixture = {
  name: string;
  method: string;
  path: string;
  input: Input;
  body: unknown;
  data: unknown;
  expected: unknown;
};
const cases: Fixture[] = [];
const first = '2027-01-12T12:00:00Z';
const last = '2027-01-12T12:30:00Z';
const period = { start: first, end: last };
const name = { firstName: 'A', lastName: 'B' };
const hour = { locationId: '1', staffId: '2', day: 1 };
const hourWire = { location_id: 1, staff_id: 2, day: 1 };
const policy = { groups: new Set(groups), readOnly: false, allowDestructive: true };

function add(
  name: string,
  method: string,
  path: string,
  input: Input,
  body: unknown,
  data?: unknown,
  expected?: unknown,
) {
  cases.push({ name: 'coconut_' + name, method, path, input, body, data, expected });
}
function reads(plural: string, singular: string, path: string, type: string, params: Input = {}) {
  const row = { id: '9', type, attributes: {} };
  add('list_' + plural, 'GET', path + '?page=1&limit=25', params, undefined, [row], [{ id: '9' }]);
  add('get_' + singular, 'GET', path + '/9', { ...params, id: '9' }, undefined, row, { id: '9' });
}

type Entry = [string, string, [Input, Input]?, [Input, Input]?, string?];
const core: Entry[] = [
  [
    'absences',
    'absence',
    [
      { ...period, locationId: '1', staffId: '2' },
      { ...period, location_id: '1', staff_id: '2' },
    ],
    [{ title: 'Out' }, { title: 'Out' }],
  ],
  [
    'adjustments',
    'adjustment',
    [
      { ...period, locationId: '1', unavailable: true },
      { ...period, location_id: 1, unavailable: true },
    ],
    [{ unavailable: false }, { unavailable: false }],
    'PATCH',
  ],
  [
    'appointments',
    'appointment',
    [
      { ...period, locationId: '1', serviceId: '2' },
      { ...period, location_id: '1', service_id: '2' },
    ],
    [{ notes: 'Hello' }, { notes: 'Hello' }],
  ],
  [
    'availability-blocks',
    'availability_block',
    [
      { ...period, locationId: '1', limit: 2 },
      { ...period, location_id: 1, limit: 2 },
    ],
    [{ limit: 4 }, { limit: 4 }],
    'PATCH',
  ],
  [
    'booking-shortcuts',
    'booking_shortcut',
    [
      { name: 'New', userId: '2' },
      { name: 'New', user_id: 2 },
    ],
    [{ name: 'X' }, { name: 'X' }],
  ],
  [
    'business-hours',
    'business_hour',
    undefined,
    [{ open: '09:00:00' }, { open: '09:00:00' }],
    'PATCH',
  ],
  [
    'categories',
    'category',
    [{ name: 'Test' }, { name: 'Test' }],
    [{ sortOrder: 2 }, { sort_order: 2 }],
  ],
  [
    'clients',
    'client',
    [name, { first_name: 'A', last_name: 'B' }],
    [{ active: true }, { active: true }],
  ],
  [
    'locations',
    'location',
    [
      {
        name: 'Branch',
        address: '1 Main',
        city: 'NY',
        country: 'US',
        timezone: 'America/New_York',
      },
      {
        name: 'Branch',
        address: '1 Main',
        city: 'NY',
        country: 'US',
        timezone: 'America/New_York',
      },
    ],
    [{ phoneExt: 5 }, { phone_ext: 5 }],
  ],
  ['notification-logs', 'notification_log'],
  [
    'questions',
    'question',
    [{ label: 'Q?' }, { label: 'Q?' }],
    [{ required: false }, { required: false }],
  ],
  [
    'queue-appointments',
    'queue_appointment',
    [
      { locationId: '1', serviceId: '2', displayName: 'A' },
      { location_id: '1', service_id: '2', display_name: 'A' },
    ],
    [{ status: 2 }, { status: 2 }],
  ],
  ['roles', 'role'],
  [
    'services',
    'service',
    [
      { name: 'Test', duration: 30 },
      { name: 'Test', duration: 30 },
    ],
    [{ groupService: true }, { group_service: true }],
  ],
  [
    'users',
    'user',
    [
      { ...name, username: 'staff' },
      { first_name: 'A', last_name: 'B', username: 'staff' },
    ],
    [{ roleId: '10' }, { role_id: '10' }],
  ],
  [
    'working-hours',
    'working_hour',
    [
      { ...hour, open: null, closed: null },
      { ...hourWire, open: null, closed: null },
    ],
    [
      { ...hour, open: '10:00:00' },
      { ...hourWire, open: '10:00:00' },
    ],
    'PATCH',
  ],
];
for (const [type, singular, create, update, method = 'PUT'] of core) {
  const plural = type.replaceAll('-', '_');
  const row = { type, id: '9', attributes: {} };
  reads(plural, singular, type, type);
  if (create)
    add(
      'create_' + singular,
      'POST',
      type,
      create[0],
      { data: { type, attributes: create[1] } },
      row,
      { id: '9' },
    );
  if (update)
    add(
      'update_' + singular,
      method,
      type + '/9',
      { id: '9', ...update[0] },
      { data: { type, id: '9', attributes: update[1] } },
      row,
      { id: '9' },
    );
  if (['clients', 'users', 'locations', 'services', 'roles'].includes(type)) {
    add(
      'list_archived_' + plural,
      'GET',
      type + '/trash?page=1&limit=25',
      {},
      undefined,
      [row],
      [{ id: '9' }],
    );
    add('archive_' + singular, 'DELETE', type + '/9', { id: '9' }, undefined);
    add(
      'restore_' + singular,
      type === 'roles' ? 'PATCH' : 'PUT',
      type + '/9/restore',
      { id: '9' },
      undefined,
      row,
      { id: '9' },
    );
  } else if (create) add('delete_' + singular, 'DELETE', type + '/9', { id: '9' }, undefined);
}

const prefillUrl = 'https://test-tenant.coconutcalendar.com/prefill?id=1';
add(
  'create_form_prefill',
  'POST',
  'form-prefills',
  { firstName: 'A' },
  { first_name: 'A' },
  { type: 'form-prefills', attributes: { url: prefillUrl } },
  { url: prefillUrl },
);
const attendee = { id: '9', type: 'attendees', attributes: { client_id: 2 } };
reads('appointment_attendees', 'appointment_attendee', 'appointments/7/attendees', 'attendees', {
  appointmentId: '7',
});
add(
  'create_appointment_attendee',
  'POST',
  'appointments/7/attendees',
  { appointmentId: '7', clientId: '2' },
  { data: { type: 'attendees', attributes: { appointment_id: '7', client_id: '2' } } },
  attendee,
  { id: '9', clientId: '2' },
);
add(
  'update_appointment_attendee',
  'PUT',
  'appointments/7/attendees/9',
  { appointmentId: '7', id: '9', walkIn: true },
  { data: { type: 'attendees', id: '9', attributes: { walk_in: true } } },
  attendee,
  { id: '9', clientId: '2' },
);
add(
  'remove_appointment_attendee',
  'DELETE',
  'appointments/7/attendees/9',
  { appointmentId: '7', id: '9' },
  undefined,
);

for (const [parent, label, key, children] of [
  ['availability-blocks', 'availability_block', 'availabilityBlockId', ['services']],
  ['categories', 'category', 'categoryId', ['clients', 'locations', 'services', 'users']],
  ['questions', 'question', 'questionId', ['services']],
  ['users', 'user', 'userId', ['assignments', 'locations', 'roles']],
  ['locations', 'location', 'locationId', ['users']],
  ['roles', 'role', 'roleId', ['users']],
] as const) {
  for (const child of children) {
    const parentInput = { [key]: '7' };
    const plural = label + '_' + child;
    const singular = plural.slice(0, -1);
    const path = parent + '/7/relationships/' + child;
    reads(plural, singular, parent + '/7/' + child, child, parentInput);
    if (parent === 'locations') continue;
    if (parent === 'roles' || child === 'roles')
      add(
        'list_' + singular + '_ids',
        'GET',
        path,
        parentInput,
        undefined,
        [{ type: child, id: '2' }],
        ['2'],
      );
    for (const [action, method] of [
      ['associate', 'POST'],
      ['disassociate', 'DELETE'],
      ['replace', 'PATCH'],
    ] as const) {
      const assignment = child === 'assignments';
      const input = assignment
        ? { assignments: [{ serviceId: '3', locationId: '4' }] }
        : { ids: ['3'] };
      const data = assignment
        ? [
            [
              { type: 'services', id: '3' },
              { type: 'locations', id: '4' },
            ],
          ]
        : [{ type: child, id: '3' }];
      add(action + '_' + plural, method, path, { ...parentInput, ...input }, { data });
    }
  }
}
const booking = { type: 'appointments', id: '9', attributes: { staff_id: 7 } };
const summary = { id: '9', staffId: '7' };
add(
  'list_admin_appointments',
  'GET',
  'admin/appointments?page=1&limit=25',
  {},
  undefined,
  [booking],
  [summary],
);
add('get_admin_appointment', 'GET', 'appointments/9', { id: '9' }, undefined, booking, summary);
add(
  'list_admin_appointments_by_staff_email',
  'GET',
  'appointments/agent%40example.org',
  { staffEmail: 'agent@example.org' },
  undefined,
  [booking],
  [summary],
);

test('the independent action inventory covers all registered names exactly once', () => {
  expect(cases.map((c) => c.name).sort()).toEqual([...catalog.keys()]);
});
test.each(cases)(
  '$name uses $method $path',
  async ({ name, method, path, input, body, data, expected }) => {
    const { coconut } = readConfig(credentials);
    const fetchFn = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ token_type: 'Bearer', expires_in: 60, access_token: 'token' }),
      )
      .mockResolvedValueOnce(
        data === undefined ? new Response(null, { status: 204 }) : Response.json({ data }),
      );
    const tools = createToolRegistry(policy, createCoconutClient(coconut, fetchFn), {});
    const result = await tools.call(name, input);
    expect(result).toMatchObject({
      structuredContent: expected === undefined ? { success: true } : { data: expected },
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const [url, init] = fetchFn.mock.calls[1]!;
    expect(String(url)).toBe(coconut.baseUrl + path);
    expect(init?.method).toBe(method);
    expect(init?.body ? JSON.parse(String(init.body)) : undefined).toEqual(body);
  },
);
