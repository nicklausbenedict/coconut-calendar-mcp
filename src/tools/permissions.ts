export const coreGroups = [
  'absences',
  'adjustments',
  'appointments',
  'availability_blocks',
  'booking_shortcuts',
  'business_hours',
  'categories',
  'clients',
  'form_prefills',
  'locations',
  'notification_logs',
  'questions',
  'queue_appointments',
  'roles',
  'services',
  'users',
  'working_hours',
] as const;

export type CoreGroup = (typeof coreGroups)[number];
export const groups = [...coreGroups, 'admin_appointments'] as const;
export type ToolGroup = (typeof groups)[number];
export type ToolAccess = 'read' | 'write' | 'destructive';

export interface ToolPolicy {
  groups: ReadonlySet<ToolGroup>;
  readOnly: boolean;
  allowDestructive: boolean;
}

export function isAllowed(policy: ToolPolicy, tool: { group: ToolGroup; access: ToolAccess }) {
  return (
    policy.groups.has(tool.group) &&
    (tool.access === 'read' ||
      (!policy.readOnly && (tool.access === 'write' || policy.allowDestructive)))
  );
}
