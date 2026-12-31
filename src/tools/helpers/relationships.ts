import { z } from 'zod';
import { id, camel, type Shape } from '../../schemas/common.js';
import { pageShape } from '../../coconut/query.js';
import { relationships, resources, resourceType } from '../../coconut/resources/catalog.js';
import { define } from './definitions.js';

const assignment = z.strictObject({ serviceId: id, locationId: id });
export function relationshipTools([parent, resource]: (typeof relationships)[number]) {
  const parentName = resources[parent].singular;
  const parentKey = camel(parentName) + 'Id';
  const parentInput = { [parentKey]: id };
  const prefix = parentName + '_';
  const name = prefix + resource;
  const label = parentName.replaceAll('_', ' ');
  const root = resourceType(parent) + '/{' + parentKey + '}/';
  const list = root + resource;
  const path = root + 'relationships/' + resource;
  const hasIds = parent === 'roles' || resource === 'roles';
  const tools = [
    define(
      parent,
      'list_' + name,
      'read',
      `List ${resource} associated with a specific ${label}.`,
      { resource, method: 'GET', path: list, list: true, paginated: true },
      { ...parentInput, ...pageShape },
    ),
    define(
      parent,
      'get_' + prefix + resources[resource].singular,
      'read',
      `Get one ${resources[resource].singular} associated with this ${label}.`,
      { resource, method: 'GET', path: list + '/{id}' },
      { ...parentInput, id },
    ),
  ];
  if (parent === 'locations') return tools;
  if (hasIds)
    tools.push(
      define(
        parent,
        'list_' + prefix + resources[resource].singular + '_ids',
        'read',
        `List only the IDs of ${resource} associated with a ${label}.`,
        { resource, method: 'GET', path, list: true, idsOnly: true, relationship: true },
        parentInput,
      ),
    );
  for (const [verb, method, description] of [
    [
      'associate',
      'POST',
      `Add ${resource} to this ${label} without replacing existing associations.`,
    ],
    [
      'replace',
      'PATCH',
      `Replace ALL ${resource} associated with this ${label}. Omitted links are removed.`,
    ],
    [
      'disassociate',
      'DELETE',
      `Remove the specified ${resource} links from this ${label} without deleting records.`,
    ],
  ] as const) {
    const values: Shape =
      resource === 'assignments'
        ? {
            assignments: z
              .array(
                verb === 'associate'
                  ? assignment.extend({
                      remoteOnly: z
                        .boolean()
                        .describe('Applies to all services at the location')
                        .optional(),
                    })
                  : assignment,
              )
              .min(1),
          }
        : {
            ids: z
              .array(id)
              .min(1)
              .describe('Related ' + resource + ' IDs'),
          };
    tools.push(
      define(
        parent,
        verb + '_' + name,
        verb === 'associate' ? 'write' : 'destructive',
        description + (hasIds ? ' Changes user access.' : ''),
        { resource, method, path, relationship: true },
        { ...parentInput, ...values },
      ),
    );
  }
  return tools;
}
