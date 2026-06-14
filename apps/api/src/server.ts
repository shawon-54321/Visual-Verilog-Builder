import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { InMemoryProjectStore } from './projectStore.js';
import { projectSchema } from './types.js';

const app = express();
const store = new InMemoryProjectStore();
const port = Number(process.env.PORT ?? 3001);

app.disable('x-powered-by');
app.use(cors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_request, response) => {
  response.json({ ok: true, service: 'visual-verilog-builder-api', timestamp: new Date().toISOString() });
});

app.get('/api/projects', async (_request, response) => {
  response.json(await store.list());
});

app.get('/api/projects/:id', async (request, response) => {
  const project = await store.get(request.params.id);
  if (!project) return response.status(404).json({ error: 'Project not found.' });
  return response.json(project);
});

app.put('/api/projects/:id', async (request, response) => {
  const project = projectSchema.parse({ ...request.body, id: request.params.id });
  return response.json(await store.put(project));
});

app.delete('/api/projects/:id', async (request, response) => {
  const deleted = await store.remove(request.params.id);
  return response.status(deleted ? 204 : 404).end();
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  if (error instanceof ZodError) return response.status(400).json({ error: 'Invalid project payload.', details: error.issues });
  console.error(error);
  return response.status(500).json({ error: 'Internal server error.' });
});

app.listen(port, () => {
  console.log(`Visual Verilog Builder API listening on http://localhost:${port}`);
});
