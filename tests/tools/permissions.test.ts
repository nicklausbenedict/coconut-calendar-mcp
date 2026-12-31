import { expect, jest, test } from '@jest/globals';
import { readConfig } from '../../src/config.js';
import { catalog, indexTools, createToolRegistry } from '../../src/tools/registry.js';
import { credentials } from '../fixtures.js';

const request = jest.fn<() => Promise<never>>();
function policy(groupList: string, readOnly: boolean, destructive: boolean) {
  return readConfig({
    ...credentials,
    COCONUT_TOOL_GROUPS: groupList,
    COCONUT_READ_ONLY: String(readOnly),
    COCONUT_ALLOW_DESTRUCTIVE: String(destructive),
  }).tools;
}
test.each([
  ['', false, true, 0],
  ['appointments', true, true, 4],
  ['appointments', false, false, 8],
  ['appointments', false, true, 10],
  ['categories', false, true, 25],
  ['admin_appointments', true, false, 3],
  ['*', true, false, 63],
  ['*', false, true, 143],
  ['*,admin_appointments', true, false, 66],
  ['*,admin_appointments', false, false, 111],
  ['*,admin_appointments', false, true, 146],
  [' appointments , appointments ', false, true, 10],
] as const)(
  'groups %s readOnly %s destructive %s expose %i tools',
  (groups, readOnly, destructive, count) => {
    const { definitions } = createToolRegistry(policy(groups, readOnly, destructive), { request });
    const names = definitions.map((t) => t.name);
    expect(names).toHaveLength(count);
    expect(names).toEqual([...new Set(names)].sort());
    expect(request).not.toHaveBeenCalled();
  },
);

test('defaults expose no tools and explicitly selected groups start read-only', () => {
  expect(readConfig(credentials).tools).toEqual({
    groups: new Set(),
    readOnly: true,
    allowDestructive: false,
  });
  const config = readConfig({ ...credentials, COCONUT_TOOL_GROUPS: 'appointments' });
  expect(createToolRegistry(config.tools, { request }).definitions.map((t) => t.name)).toEqual([
    'coconut_get_appointment',
    'coconut_get_appointment_attendee',
    'coconut_list_appointment_attendees',
    'coconut_list_appointments',
  ]);
});

test.each([
  ['COCONUT_TOOL_GROUPS', 'unknown'],
  ['COCONUT_TOOL_GROUPS', 'users,,roles'],
  ['COCONUT_READ_ONLY', 'no'],
  ['COCONUT_ALLOW_DESTRUCTIVE', '1'],
])('reject invalid %s', (key, value) =>
  expect(() => readConfig({ ...credentials, [key]: value })).toThrow(key),
);

test('duplicate names are fatal', () => {
  const tool = catalog.get('coconut_get_appointment')!;
  expect(() => indexTools([tool, tool])).toThrow('Duplicate');
});

test('execution checks permissions even after selection', async () => {
  const settings = policy('appointments', false, true);
  const tools = createToolRegistry(settings, { request });
  settings.readOnly = true;
  for (const name of [
    'delete_appointment',
    'create_appointment',
    'list_admin_appointments',
    'list_users',
  ]) {
    expect(await tools.call('coconut_' + name, {})).toMatchObject({ isError: true });
  }
  expect(request).not.toHaveBeenCalled();
});
