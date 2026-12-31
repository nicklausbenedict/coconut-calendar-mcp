import { snake, type Values } from '../../schemas/common.js';
import { CoconutError } from '../errors.js';
import { resourceType, type Resource } from './catalog.js';

const csvFields = new Set(['byMonth', 'byMonthDay', 'byWeekDay', 'spokenLanguages']);
const integerIds = new Set([
  'adjustments',
  'availability_blocks',
  'booking_shortcuts',
  'working_hours',
]);
function attributes(values: Values, resource: Resource) {
  const result: Values = {};
  for (const [key, value] of Object.entries(values)) {
    if (key === 'passwordRef') continue;
    if (Array.isArray(value) && csvFields.has(key)) result[snake(key)] = value.join(',');
    else if (key === 'settings' && value) result.settings = attributes(value as Values, resource);
    else if (
      typeof value === 'string' &&
      key.endsWith('Id') &&
      key !== 'externalId' &&
      (integerIds.has(resource) || key === 'groupId' || key === 'meetingLinkId')
    ) {
      const numeric = Number(value);
      if (!Number.isSafeInteger(numeric)) throw new CoconutError('invalid_request');
      result[snake(key)] = numeric;
    } else result[snake(key)] = value;
  }
  return result;
}

function record(type: string, values: Values, resource: Resource) {
  const { id, attendees, answers, ...fields } = values;
  const data: Values = {
    type,
    ...(id !== undefined && { id }),
    attributes: attributes(fields, resource),
  };
  const children = attendees ?? answers;
  if (Array.isArray(children)) {
    const childType = attendees ? 'attendees' : 'answers';
    data.relationships = {
      [childType]: { data: children.map((child) => record(childType, child, resource)) },
    };
  }
  return data;
}

export function writeBody(resource: Resource, input: Values, env: NodeJS.ProcessEnv) {
  const { notify, passwordRef, ...values } = input;
  if (resource === 'form_prefills') return attributes(values, resource);
  if (resource === 'users' && passwordRef !== undefined) {
    if (typeof passwordRef !== 'string' || !/^[A-Z0-9_]+$/.test(passwordRef))
      throw new CoconutError('invalid_request');
    const password = env['COCONUT_USER_PASSWORD_' + passwordRef];
    if (!password) throw new CoconutError('invalid_request', undefined, undefined, ['passwordRef']);
    values.password = password;
  }
  return {
    data: record(resourceType(resource), values, resource),
    ...(notify && typeof notify === 'object' ? { meta: { notify } } : {}),
  };
}

export function relationshipBody(resource: Resource, input: Values) {
  if (resource === 'assignments') {
    const assignments = input.assignments as {
      serviceId: string;
      locationId: string;
      remoteOnly?: boolean;
    }[];
    return {
      data: assignments.map(({ serviceId, locationId, remoteOnly }) => [
        { type: 'services', id: serviceId },
        {
          type: 'locations',
          id: locationId,
          ...(remoteOnly !== undefined && { remote_only: remoteOnly }),
        },
      ]),
    };
  }
  return { data: (input.ids as string[]).map((id) => ({ type: resourceType(resource), id })) };
}
