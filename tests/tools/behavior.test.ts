import { expect, jest, test } from '@jest/globals';
import { createToolRegistry } from '../../src/tools/registry.js';
import { groups } from '../../src/tools/permissions.js';
import { createCoconutClient } from '../../src/coconut/client.js';
import { readConfig } from '../../src/config.js';
import { credentials } from '../fixtures.js';

const { coconut } = readConfig(credentials);
const start = '2027-01-01T11:00:00-05:00';
const end = '2027-01-01T12:00:00-05:00';
const meeting = { locationId: '1', serviceId: '2', start, end };
const account = { firstName: 'Sam', lastName: 'Smith', username: 'sam' };
const env = { COCONUT_USER_PASSWORD_ONBOARDING: 'sensitive-password', OTHER: 'forbidden' };
function setup(response = new Response(null, { status: 204 })) {
  const network = jest
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ access_token: 'token', token_type: 'Bearer', expires_in: 60 }),
    )
    .mockResolvedValueOnce(response);
  const tools = createToolRegistry(
    { groups: new Set(groups), readOnly: false, allowDestructive: true },
    createCoconutClient(coconut, network),
    env,
  );
  const body = () => JSON.parse(String(network.mock.calls[1]?.[1]?.body));
  const query = () => new URL(String(network.mock.calls[1]?.[0])).searchParams;
  return { network, body, query, call: tools.call };
}

test.each([
  ['create_appointment', { ...meeting, start: end }],
  ['create_availability_block', { locationId: '1', start, end, limit: 51 }],
  ['create_appointment', { ...meeting, start: '2027-01-01T14:00:00' }],
  ['create_appointment', { ...meeting, attendees: [{ clientId: '3' }] }],
  ['update_appointment', { id: '1', notify: { client: true } }],
  ['update_appointment', { id: '1', status: 17 }],
  ['update_appointment_attendee', { appointmentId: '3', id: '2' }],
  ['create_user', { ...account, password: 'sensitive-password' }],
  ['create_user', { ...account, passwordRef: 'UNKNOWN' }],
  ['update_user', { id: '1', passwordRef: 'OTHER' }],
  ['update_user', { id: '1', passwordRef: '../API_SECRET' }],
  [
    'create_form_prefill',
    { redirectUrl: 'https://example.org', bookingShortcutUrl: 'https://example.org' },
  ],
  ['create_form_prefill', { expiresAt: '2020-01-01T00:00:00Z' }],
  ['create_queue_appointment', { locationId: '1', serviceId: '2' }],
  [
    'create_adjustment',
    { start, end, locationId: '2', unavailable: true, frequency: 'WEEKLY', interval: 2 },
  ],
  [
    'create_location',
    { name: 'Office', address: '1 Main', city: 'NY', country: 'US', timezone: 'invalid' },
  ],
  ['update_business_hour', { id: '2', closed: '25:00:00' }],
  ['list_appointments', { limit: 101 }],
  ['list_appointments', { startFrom: end, startTo: start }],
  ['list_appointments', { startFrom: start, start: { lt: end } }],
  ['list_appointments', { created: {} }],
  ['list_appointments', { unsupported: true }],
  ['get_client', { id: '../appointments' }],
  ['replace_category_locations', { categoryId: '5', ids: [] }],
  ['associate_user_assignments', { userId: '1', assignments: [{ serviceId: '1' }] }],
  ['list_admin_appointments_by_staff_email', { staffEmail: 'not-an-email' }],
] as const)('rejects invalid %s input before network access', async (name, input) => {
  const { network, call } = setup();
  const result = await call('coconut_' + name, input);
  expect(result).toMatchObject({ isError: true });
  expect(JSON.stringify(result)).not.toContain('sensitive-password');
  expect(network).not.toHaveBeenCalled();
});

test('encodes filters, repeat parameters, sorting and validated navigation with compact summaries', async () => {
  const base = coconut.baseUrl + 'appointments?limit=10&page=';
  const { query, call } = setup(
    Response.json(
      {
        data: [
          {
            id: 1,
            type: 'appointments',
            attributes: {
              staff_id: 9,
              notes: 'private',
              client_email: 'private',
              start,
              end,
              meeting_method: 3,
            },
          },
        ],
      },
      {
        headers: { Link: '<' + base + '3>; rel="next", <' + base + '1>; rel="prev"' },
      },
    ),
  );
  const response = await call('coconut_list_appointments', {
    page: 2,
    limit: 10,
    startFrom: start,
    startTo: end,
    staffId: ['1', '2'],
    status: [1, 4],
    sort: ['-start', 'locationId'],
    locationId: { notIn: ['3', '4'] },
    serviceId: { empty: true },
    updated: { gt: start, lte: end },
    confirmed: true,
  });
  const params = query();
  expect(Object.fromEntries(params)).toMatchObject({
    page: '2',
    limit: '10',
    sort: '-start,location_id',
    'filter[staff_id][in]': '1,2',
    'filter[start][gte]': start,
    'filter[start][lt]': end,
    'filter[updated][gt]': start,
    'filter[updated][lte]': end,
    'filter[location_id][nin]': '3,4',
    'filter[service_id][empty]': '',
    'filter[confirmed]': '1',
  });
  expect(params.getAll('filter[status][]')).toEqual(['1', '4']);
  expect(response).toMatchObject({
    structuredContent: {
      pagination: { page: 2, limit: 10, count: 1, nextPage: 3, previousPage: 1 },
      data: [{ id: '1', staffId: '9', start, end, meetingMethod: 3 }],
    },
  });
  expect(JSON.stringify(response)).not.toContain('private');
});

test.each([
  'https://other.example/api/v2/users?page=2',
  coconut.baseUrl + 'roles?page=2',
  coconut.baseUrl + 'users?page=-1',
  'http://[',
])('ignores invalid navigation links %s', async (link) => {
  const { call, network } = setup(
    Response.json({ data: [] }, { headers: { link: '<' + link + '>; rel="next"' } }),
  );
  const result = await call('coconut_list_users', {});
  expect(result).toMatchObject({
    structuredContent: { data: [], pagination: { nextPage: null, count: 0 } },
  });
  expect(network).toHaveBeenCalledTimes(2);
});

test('serializes attendees, answers and optional notifications', async () => {
  const { call, body } = setup(
    Response.json({ data: { type: 'appointments', id: '7', attributes: { location_id: 1 } } }),
  );
  await call('coconut_create_appointment', {
    ...meeting,
    notify: { client: true, user: false },
    attendees: [
      {
        clientId: '5',
        confirmCode: '1234567890123456',
        answers: [{ questionId: '3', value: 'Yes' }],
      },
    ],
  });
  expect(body()).toMatchObject({
    meta: { notify: { client: true, user: false } },
    data: {
      relationships: {
        attendees: {
          data: [
            {
              type: 'attendees',
              attributes: { client_id: '5', confirm_code: '1234567890123456' },
              relationships: {
                answers: {
                  data: [{ type: 'answers', attributes: { question_id: '3', value: 'Yes' } }],
                },
              },
            },
          ],
        },
      },
    },
  });
});
test('removals accept notification metadata', async () => {
  const { call, body } = setup();
  await call('coconut_delete_appointment', { id: '1', notify: { client: true } });
  expect(body()).toEqual({ meta: { notify: { client: true } } });
});

test('resolves only named password references and never returns passwords', async () => {
  const { call, body } = setup(
    Response.json({
      data: {
        type: 'users',
        id: '1',
        attributes: {
          username: 'sam',
          password: env.COCONUT_USER_PASSWORD_ONBOARDING,
          api_secret: 'forbidden',
        },
      },
    }),
  );
  const result = await call('coconut_create_user', { ...account, passwordRef: 'ONBOARDING' });
  expect(body().data.attributes.password).toBe(env.COCONUT_USER_PASSWORD_ONBOARDING);
  expect(body().data.attributes.password_ref).toBeUndefined();
  expect(result).toMatchObject({ structuredContent: { data: { id: '1', username: 'sam' } } });
  expect(JSON.stringify(result)).not.toMatch(/password|ONBOARDING|forbidden/);
});

test('limits Admin results and preserves include syntax', async () => {
  const { call, query } = setup(
    Response.json({
      data: [
        { id: '3', type: 'appointments', attributes: { staff_id: 9, status: 1, notes: 'private' } },
      ],
      included: [{ type: 'clients', id: '2', attributes: { email: 'private', first_name: 'Sam' } }],
    }),
  );
  const response = await call('coconut_get_admin_appointment', {
    id: '3',
    include: ['attendees', 'additionalUsers.organizations'],
    fields: { appointments: ['staffId', 'status'], clients: ['firstName'] },
  });
  expect(query().get('include')).toBe('attendees,additionalUsers.organizations');
  expect(query().get('fields[appointments]')).toBe('staff_id,status');
  expect(response).toMatchObject({
    structuredContent: {
      data: { staffId: '9', status: 1 },
      included: [{ type: 'clients', id: '2', firstName: 'Sam' }],
    },
  });
  expect(JSON.stringify(response)).not.toContain('private');
});
test('maps assignment remote-only flags onto the location', async () => {
  const { call, body } = setup();
  await call('coconut_associate_user_assignments', {
    userId: '3',
    assignments: [{ locationId: '1', serviceId: '2', remoteOnly: true }],
  });
  expect(body().data[0][1]).toEqual({ type: 'locations', id: '1', remote_only: true });
});
test('serializes recurring adjustments', async () => {
  const { call, body } = setup();
  await call('coconut_create_adjustment', {
    start,
    end,
    locationId: '2',
    unavailable: false,
    frequency: 'WEEKLY',
    interval: 1,
    byWeekDay: ['MO', 'WE'],
  });
  expect(body().data.attributes.by_week_day).toBe('MO,WE');
});

test.each([
  [403, 'forbidden'],
  [404, 'not_found'],
  [409, 'conflict'],
  [422, 'validation'],
  [429, 'rate_limit'],
  [500, 'api'],
] as const)('maps status %i without disclosing upstream content', async (status, code) => {
  const { call } = setup(
    Response.json(
      {
        errors: [
          { source: { pointer: '/data/attributes/username' }, detail: 'private' },
          { source: { pointer: '/private' } },
        ],
      },
      { status, headers: { 'Retry-After': '22' } },
    ),
  );
  const result = await call('coconut_update_user', { id: '1', username: 'sam' });
  expect(result).toMatchObject({ isError: true });
  const error = JSON.parse(result.content[0]!.text);
  expect(error).toMatchObject({ code, status });
  if (status === 422) expect(error.fields).toEqual(['username']);
  if (status === 429) expect(error.retryAfter).toBe('22');
  expect(JSON.stringify(result)).not.toContain('private');
});
test.each([
  { data: {} },
  { data: [{ id: '1', type: 'appointments' }] },
  { data: [{ id: '1', type: 'appointments', attributes: { status: { message: 'bad' } } }] },
  { data: [{ id: '1', type: 'appointments', attributes: { staff_id: false } }] },
  { data: [{ id: '1', type: 'users', attributes: {} }] },
])('rejects malformed Coconut responses', async (raw) => {
  const { call } = setup(Response.json(raw));
  expect((await call('coconut_list_appointments', {})).content[0]?.text).toContain(
    'invalid_response',
  );
});
test('propagates cancellation before authentication', async () => {
  const { call, network } = setup();
  expect((await call('coconut_list_clients', {}, AbortSignal.abort())).content[0]?.text).toContain(
    'cancelled',
  );
  expect(network).not.toHaveBeenCalled();
});
