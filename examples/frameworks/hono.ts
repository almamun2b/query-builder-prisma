import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { listUsers, toErrorResponse } from '../validation';

/** Runs on Node.js, Bun, Deno, Cloudflare Workers and Vercel. */
export const app = new Hono();

app.get('/users', async (c) => c.json(await listUsers(c.req.query())));

app.onError((error, c) => {
  try {
    const { status, body } = toErrorResponse(error);
    return c.json(body, status as ContentfulStatusCode);
  } catch {
    return c.json({ error: 'Internal error' }, 500);
  }
});
