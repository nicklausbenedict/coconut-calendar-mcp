import type { z } from 'zod';
import type { Endpoint } from '../coconut/resources/index.js';
import type { Shape } from '../schemas/common.js';
import type { ToolGroup, ToolAccess } from './permissions.js';

export interface ToolDefinition {
  group: ToolGroup;
  name: string;
  title: string;
  description: string;
  access: ToolAccess;
  endpoint: Endpoint;
  inputSchema: z.ZodObject<Shape>;
  outputSchema: z.ZodObject;
}
