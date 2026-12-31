/** Every recipe answers the same requests the same way, on the real framework. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { NextRequest } from 'next/server.js';
import { renderToString } from 'react-dom/server';
import { app as expressApp } from './express';
import { app as fastifyApp } from './fastify';
import { app as honoApp } from './hono';
import { UsersModule } from './nestjs';
import UsersPage from './nextjs-page';
import { GET } from './nextjs-route';

type Get = (path: string) => Promise<Response>;

const server = expressApp.listen(0);
await fastifyApp.listen({ port: 0 });
const nest = await NestFactory.create(UsersModule, { logger: false });
await nest.listen(0);
after(async () => {
  server.close();
  await Promise.all([fastifyApp.close(), nest.close()]);
});

const http = (address: unknown): Get => {
  const { port } = address as AddressInfo;
  return (path) => fetch(`http://127.0.0.1:${String(port)}${path}`);
};
const recipes: Record<string, Get> = {
  express: http(server.address()),
  fastify: http(fastifyApp.server.address()),
  hono: async (path) => honoApp.request(path),
  nestjs: http(nest.getHttpServer().address()),
  nextjs: (path) => GET(new NextRequest(`http://localhost${path}`)),
};

for (const [name, get] of Object.entries(recipes)) {
  test(name, async () => {
    const ok = await get('/users?q=ada&sort=email&page=1&limit=2');
    assert.equal(ok.status, 200);
    const { meta, data } = (await ok.json()) as { meta: object; data: { email: string }[] };
    assert.deepEqual(meta, { page: 1, limit: 2, total: 6, totalPage: 3 });
    assert.equal(data.length, 2);

    const refused = await get('/users?sort=passwordHash');
    assert.equal(refused.status, 400);
    assert.equal(((await refused.json()) as { param: string }).param, 'sortBy');
  });
}

test('nextjs server component', async () => {
  const page = await UsersPage({ searchParams: Promise.resolve({ q: 'ada', limit: '2' }) });
  assert.match(renderToString(page), /6<!-- --> users/);
});
