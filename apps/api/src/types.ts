import { z } from 'zod';

export const projectSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  moduleName: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  nodes: z.array(z.unknown()),
  edges: z.array(z.unknown()),
});

export type ProjectRecord = z.infer<typeof projectSchema>;
