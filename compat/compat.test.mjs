/**
 * The published claims, checked against a real Prisma client (see setup.mjs).
 * Runs on the built package: `npm run build` in the repository root first.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { QueryBuilder } = await import(process.env.QB_DIST ?? '../dist/index.js');
const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const major = Number(require('@prisma/client/package.json').version.split('.')[0]);
const schema = readFileSync(new URL('schema.prisma', import.meta.url), 'utf8');
const dialect = schema.includes('provider = "postgresql"') ? 'postgresql' : 'sqlite';
const url = dialect === 'sqlite' ? 'file:./compat.db' : process.env.DATABASE_URL;

const queries = [];
async function createClient() {
  const log = [{ emit: 'event', level: 'query' }];
  let client;
  if (major >= 7) {
    if (dialect === 'sqlite') {
      const { PrismaBetterSqlite3 } = await import('@prisma/adapter-better-sqlite3');
      client = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }), log });
    } else {
      const { PrismaPg } = await import('@prisma/adapter-pg');
      client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }), log });
    }
  } else {
    client = new PrismaClient({ datasources: { db: { url } }, log });
  }
  client.$on('query', (event) => queries.push(event.query));
  return client;
}

const prisma = await createClient();
const day = (n) => new Date(Date.UTC(2026, 0, n));

async function clear() {
  await prisma.post.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.event.deleteMany();
}

/** Walk every page forward with a fresh builder per page, like a client would. */
async function walk(makeBuilder, { limit, cursorType, strict = false, direction = 'forward' }) {
  const pages = [];
  let cursor;
  for (let guard = 0; guard < 400; guard += 1) {
    const page = await makeBuilder()
      .cursorPaginate({ cursor, cursorType, limit, strict, direction })
      .executeWithCursor();
    pages.push(page);
    cursor = direction === 'forward' ? page.meta.nextCursor : page.meta.prevCursor;
    if (cursor === null) return pages;
  }
  throw new Error('cursor walk did not terminate');
}

before(async () => {
  assert.equal(await prisma.user.count(), 0, 'compat tests need an empty database');
  // 23 users, only three distinct statuses and two distinct timestamps: many sort ties.
  for (let i = 1; i <= 23; i += 1) {
    await prisma.user.create({
      data: {
        id: i,
        email: i % 2 ? `Ada${i}@x.dev` : `bob${i}@x.dev`,
        name: i % 5 ? `N${i}` : null,
        status: ['ACTIVE', 'INVITED', 'BANNED'][i % 3],
        createdAt: day(i % 2 ? 1 : 2),
        profile: { create: { bio: i % 4 ? 'Engineer' : 'Designer', size: i * 10 } },
        posts: { create: [{ id: `p${i}`, title: `T${i}`, rating: i % 5 }] },
      },
    });
  }
  // Enough rows with equal ratings that PostgreSQL picks a different plan (and tie order) per page.
  await prisma.post.createMany({
    data: Array.from({ length: 3000 }, (_, i) => ({
      id: `x${String((i * 7919) % 3000).padStart(4, '0')}`,
      title: i % 3 ? 'a' : 'b',
      rating: 100 + (i % 5),
      authorId: 1,
    })),
  });
  for (let i = 1; i <= 7; i += 1) {
    await prisma.event.create({ data: { id: BigInt(i), at: day(i), kind: 'k' } });
  }
});

after(async () => {
  await clear();
  await prisma.$disconnect();
});

describe(`Prisma ${major} on ${dialect}`, () => {
  test('search is case-insensitive for ASCII with the matching dialect', async () => {
    const rows = await new QueryBuilder(prisma.user, { dialect })
      .search({ searchText: 'aDA', fields: ['email', 'name'] })
      .execute();
    assert.equal(rows.length, 12);
  });

  test('filter, range over a relation path and executeWithMeta', async () => {
    const { meta, data } = await new QueryBuilder(prisma.user)
      .filter({ status: 'ACTIVE', name: undefined })
      .range({ 'profile.size': { from: 50, to: 200 }, createdAt: { from: day(1) } })
      .sortBy({ sortBy: 'profile.size', sortOrder: 'asc' })
      .paginate({ page: 2, limit: 2 })
      .executeWithMeta();
    assert.deepEqual(
      data.map((u) => u.id),
      [12, 15],
    );
    assert.deepEqual(meta, { page: 2, limit: 2, total: 5, totalPage: 3 });
  });

  test('projections return the selected shape', async () => {
    const row = await new QueryBuilder(prisma.user)
      .select({ id: true, posts: { select: { title: true } } })
      .filter({ id: 3 })
      .firstOrThrow();
    assert.deepEqual(row, { id: 3, posts: [{ title: 'T3' }] });
  });

  for (const sortOrder of ['asc', 'desc']) {
    test(`cursor walk over a non-unique ${sortOrder} sort sees every row once`, async () => {
      const make = () => new QueryBuilder(prisma.user).sortBy({ sortBy: 'createdAt', sortOrder });
      const pages = await walk(make, { limit: 4, cursorType: 'number' });
      const ids = pages.flatMap((p) => p.data.map((u) => u.id));
      assert.equal(ids.length, 23);
      assert.equal(new Set(ids).size, 23);
    });
  }

  test('a long walk over heavy ties neither skips nor repeats rows', async () => {
    const make = () =>
      new QueryBuilder(prisma.post)
        .filter({ title: 'b' })
        .range({ rating: { from: 100 } })
        .sortBy({ sortBy: 'rating', sortOrder: 'desc' });
    const ids = (await walk(make, { limit: 10 })).flatMap((p) => p.data.map((r) => r.id));
    assert.equal(ids.length, 1000);
    assert.equal(new Set(ids).size, 1000);
  });

  test('a cursor page over a non-unique sort is ordered by the tie-breaker too', async () => {
    queries.length = 0;
    await new QueryBuilder(prisma.user)
      .sortBy({ sortBy: 'createdAt', sortOrder: 'desc' })
      .cursorPaginate({ cursor: 10, limit: 4 })
      .executeWithCursor();
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Without it Prisma drops the LIMIT and loads every remaining row into memory.
    const page = queries.find((q) => /ORDER BY/i.test(q)) ?? '';
    assert.match(page, /createdAt.{1,2} DESC, .*id.{1,2} DESC\s+LIMIT/, page);
  });

  test('strict flags are exact when walking back from a one-row last page', async () => {
    const make = () => new QueryBuilder(prisma.event).sortBy({ sortBy: 'id', sortOrder: 'asc' });
    const pages = await walk(make, { limit: 3, cursorType: 'bigint', strict: true });
    assert.deepEqual(
      pages.map((p) => p.data.length),
      [3, 3, 1],
    );
    assert.equal(pages[2].meta.hasPrevPage, true);
    const back = await make()
      .cursorPaginate({
        cursor: pages[2].meta.prevCursor,
        cursorType: 'bigint',
        limit: 3,
        direction: 'backward',
        strict: true,
      })
      .executeWithCursor();
    assert.deepEqual(
      back.data.map((e) => Number(e.id)),
      [4, 5, 6],
    );
    assert.equal(back.meta.hasNextPage, true);
    assert.equal(back.meta.nextCursor, '6');
  });

  test('rows that leave the filter between pages do not hide the next ones', async () => {
    // A batch job: every processed row stops matching, the cursor row included.
    const done = [];
    let cursor;
    for (let page = 0; page < 10; page += 1) {
      const { data, meta } = await new QueryBuilder(prisma.event)
        .filter({ kind: 'k' })
        .sortBy({ sortBy: 'id', sortOrder: 'asc' })
        .cursorPaginate({ cursor, cursorType: 'bigint', limit: 3 })
        .executeWithCursor();
      for (const event of data) {
        done.push(Number(event.id));
        await prisma.event.update({ where: { id: event.id }, data: { kind: 'done' } });
      }
      cursor = meta.nextCursor;
      if (cursor === null) break;
    }
    await prisma.event.updateMany({ data: { kind: 'k' } });
    assert.deepEqual(done, [1, 2, 3, 4, 5, 6, 7]);
  });

  test('a unique DateTime column works as cursorField', async () => {
    const make = () => new QueryBuilder(prisma.event).sortBy({ sortBy: 'at', sortOrder: 'asc' });
    const first = await make().cursorPaginate({ cursorField: 'at', limit: 5 }).executeWithCursor();
    const second = await make()
      .cursorPaginate({ cursorField: 'at', cursor: first.meta.nextCursor, limit: 5 })
      .executeWithCursor();
    assert.deepEqual(
      second.data.map((e) => Number(e.id)),
      [6, 7],
    );
  });

  test('Prisma rejects a non-unique cursorField (documented)', async () => {
    await assert.rejects(
      new QueryBuilder(prisma.user)
        .sortBy({ sortBy: 'createdAt' })
        .cursorPaginate({ cursorField: 'createdAt', cursor: day(1), limit: 5 })
        .executeWithCursor(),
    );
  });

  test('search reaches a to-one relation by dot path', async () => {
    const rows = await new QueryBuilder(prisma.user, { dialect })
      .search({ searchText: 'designer', fields: ['profile.bio'] })
      .execute();
    assert.equal(rows.length, 5);
  });

  test('omit() leaves the field out and combines with include', { skip: major < 6 }, async () => {
    const row = await new QueryBuilder(prisma.user)
      .omit({ email: true })
      .include({ profile: { select: { bio: true } } })
      .filter({ id: 1 })
      .firstOrThrow();
    assert.deepEqual(row, {
      id: 1,
      name: 'N1',
      status: 'INVITED',
      createdAt: day(1),
      profile: { bio: 'Engineer' },
    });
  });

  // `omit` became generally available in Prisma 6.
  test('select() wins over custom({ omit })', { skip: major < 6 }, async () => {
    const row = await new QueryBuilder(prisma.user)
      .custom({ omit: { email: true } })
      .select({ id: true })
      .filter({ id: 1 })
      .firstOrThrow();
    assert.deepEqual(row, { id: 1 });
  });
});
