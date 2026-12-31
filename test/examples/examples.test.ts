/** Runs every example the documentation shows, against the in-memory client. */
import { describe, expect, it } from 'vitest';
import * as cursor from '../../examples/cursor-pagination';
import * as batch from '../../examples/export-and-batch';
import { postConnection } from '../../examples/graphql-relay';
import * as tenant from '../../examples/multi-tenant';
import * as offset from '../../examples/offset-pagination';
import { prisma } from '../../examples/prisma';
import * as projections from '../../examples/projections';
import * as search from '../../examples/search-and-filter';
import * as sorting from '../../examples/sorting';
import * as validation from '../../examples/validation';
import { QueryInputError } from '../../src/index';

const published = await prisma.post.count({ where: { status: 'PUBLISHED' } });

describe('search and filter', () => {
  it('treats every parameter as optional', async () => {
    expect(await search.listUsers({})).toHaveLength(48);
    const adas = await search.listUsers({ q: 'ADA', status: 'ACTIVE' });
    expect(adas.length).toBeGreaterThan(0);
    expect(adas.every((u) => u.email.startsWith('ada') && u.status === 'ACTIVE')).toBe(true);
  });

  it('searches relations and requires every word', async () => {
    const people = await search.searchPeople('dhaka');
    expect(people.length).toBeGreaterThan(0);
    const both = await search.searchEveryWord('ada dhaka');
    expect(both.length).toBeLessThan(people.length);
  });

  it('applies ranges, operators and relation filters', async () => {
    expect(await search.usersCreatedBetween('2026-01-03', '2026-01-05')).toHaveLength(12);
    expect(await search.usersCreatedBetween()).toHaveLength(48);
    expect((await search.influencers(4000)).length).toBeGreaterThan(0);
    const staff = await search.staffOutsideExampleDomain();
    expect(staff.every((u) => u.role !== 'MEMBER' && u.deletedAt === null)).toBe(true);
    expect((await search.authorsWithPopularPosts(9000)).length).toBeGreaterThan(0);
    const attention = await search.needsAttention();
    expect(attention.every((u) => u.status === 'SUSPENDED' || u.name === null)).toBe(true);
  });

  it('reads a list from one parameter', async () => {
    const staff = await search.usersByRoles('ADMIN,EDITOR');
    expect(new Set(staff.map((u) => u.role))).toEqual(new Set(['ADMIN', 'EDITOR']));
    expect(await search.usersByRoles()).toHaveLength(48);
    expect(() => search.usersByRoles('ROOT')).toThrow(QueryInputError);
  });
});

describe('sorting', () => {
  it('sorts by allowed fields only', async () => {
    const users = await sorting.sortedUsers({ sort: 'email', order: 'asc' });
    expect(users.map((u) => u.email)).toEqual(users.map((u) => u.email).sort());
    expect(() => sorting.sortedUsers({ sort: 'passwordHash' })).toThrow(QueryInputError);
    expect(() => sorting.sortedUsers({ order: 'sideways' })).toThrow(QueryInputError);
  });

  it('sorts by several keys, a relation count and a sort parameter', async () => {
    const byRole = await sorting.usersByRoleThenName();
    expect(byRole[0]?.role).toBe('ADMIN');
    expect(await sorting.topAuthors(3)).toHaveLength(3);
    const posts = await sorting.sortedPosts('-views');
    expect(posts[0]?.views).toBe(Math.max(...posts.map((p) => p.views)));
  });
});

describe('offset pagination', () => {
  it('returns pages, totals and dashboard figures', async () => {
    const { meta, data } = await offset.adminTable({ page: '2', limit: '20' });
    expect(meta).toEqual({ page: 2, limit: 20, total: 48, totalPage: 3 });
    expect(Object.keys(data[0] ?? {})).toEqual(['id', 'email', 'role', 'createdAt']);
    expect(await offset.quickPage(10, 10)).toMatchObject({ hasNextPage: false });
    expect((await offset.postsWithoutTotal(1)).meta.total).toBeNull();
    const figures = await offset.dashboard('acme');
    expect(figures.active).toBeLessThan(figures.total);
    expect(figures.latest?.id).toBeGreaterThan(0);
  });
});

/** Follow a cursor until it ends and collect the ids. */
async function walk(
  load: (
    cursor?: string,
  ) => Promise<{ data: { id: unknown }[]; meta: { nextCursor: string | null } }>,
) {
  const ids: unknown[] = [];
  let next: string | null | undefined;
  do {
    const page = await load(next ?? undefined);
    ids.push(...page.data.map((row) => row.id));
    next = page.meta.nextCursor;
  } while (next);
  return ids;
}

describe('cursor pagination', () => {
  it('sees every row once, for every kind of id', async () => {
    const all = {
      [published]: await walk(cursor.feed),
      48: await walk(cursor.usersAfter),
      30: await walk(cursor.eventsAfter),
    };
    for (const [count, ids] of Object.entries(all)) {
      expect(ids).toHaveLength(Number(count));
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(await walk(cursor.eventsByTime)).toHaveLength(30);
  });

  it('goes back to the page it came from', async () => {
    const first = await cursor.feedPage({});
    const second = await cursor.feedPage({ after: first.meta.nextCursor ?? '' });
    const back = await cursor.feedPage({ before: second.meta.prevCursor ?? '' });
    expect(back.data).toEqual(first.data);
    expect(back.meta).toMatchObject({ hasPrevPage: false, hasNextPage: true });
  });

  it('loads chat history upwards, oldest first', async () => {
    const latest = await cursor.chatHistory();
    const older = await cursor.chatHistory(latest.loadOlder ?? undefined);
    const times = [...older.messages, ...latest.messages].map((m) => m.publishedAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times).toHaveLength(40);
  });

  it('serves a Relay connection in both directions', async () => {
    const first = await postConnection({ first: 5 });
    const second = await postConnection({ first: 5, after: first.pageInfo.endCursor });
    expect(second.pageInfo.hasPreviousPage).toBe(true);
    const back = await postConnection({ last: 5, before: second.pageInfo.startCursor });
    expect(back.edges).toEqual(first.edges);
    await expect(postConnection({ after: 'nonsense' })).rejects.toThrow(QueryInputError);
  });
});

describe('projections', () => {
  it('returns the projected shapes', async () => {
    expect((await projections.contacts())[0]?.label).toContain('@example.com');
    const page = await projections.userPage(1);
    expect(page.total).toBeGreaterThanOrEqual(page.latest.length);
    await expect(projections.userPage(999)).rejects.toThrow('no rows');
    expect((await projections.safeUsers())[0]).not.toHaveProperty('passwordHash');
    expect(await projections.passthrough()).toHaveLength(5);
  });
});

describe('scoping', () => {
  it('never leaves the seed', async () => {
    const admins = await tenant.activeAdmins();
    expect(admins.every((u) => u.deletedAt === null && u.role === 'ADMIN')).toBe(true);
    const { data, meta } = await tenant.listTenantUsers({ tenantId: 'acme' }, {});
    expect(data.every((u) => u.tenantId === 'acme')).toBe(true);
    expect(meta.total).toBeLessThan(48);
    const visible = await tenant.visiblePosts({ id: 1, role: 'MEMBER' });
    expect(visible.every((p) => p.status === 'PUBLISHED' || p.authorId === 1)).toBe(true);
  });
});

describe('validation', () => {
  const answer = (query: Record<string, unknown>) => {
    try {
      void validation.listUsers(query);
      return 200;
    } catch (error) {
      return validation.toErrorResponse(error).body;
    }
  };

  it('answers 400 for everything a hostile query string can hold', () => {
    expect(answer({ q: 'ada', page: '1', role: 'ADMIN', sort: 'email', order: 'asc' })).toBe(200);
    expect(answer({ role: { not: 'x' } })).toMatchObject({ param: 'role' });
    expect(answer({ q: ['a', 'b'] })).toMatchObject({ param: 'searchText' });
    expect(answer({ sort: ['a', 'b'] })).toMatchObject({ param: 'sortBy' });
    expect(answer({ sort: 'passwordHash' })).toMatchObject({ param: 'sortBy' });
    expect(answer({ sort: 'email', order: 'up' })).toMatchObject({ param: 'sortOrder' });
    expect(answer({ limit: '100000' })).toMatchObject({ param: 'limit' });
    expect(answer({ page: '1.5' })).toMatchObject({ param: 'page' });
  });

  it('passes unknown errors on', () => {
    expect(() => validation.toErrorResponse(new Error('boom'))).toThrow('boom');
  });
});

describe('export and batch', () => {
  it('iterates and streams every row', async () => {
    let seen = 0;
    for await (const post of batch.allPosts(7)) seen += post.id ? 1 : 0;
    expect(seen).toBe(published);
    const csv = await new Response(batch.csvStream()).text();
    expect(csv.trim().split('\n')).toHaveLength(published + 1);
  });

  it('processes each row once and resumes from the saved cursor', async () => {
    const saved: (string | null)[] = [];
    const handled: number[] = [];
    const save = (cursorValue: string | null) => Promise.resolve(void saved.push(cursorValue));
    const handle = (ids: number[]) => Promise.resolve(void handled.push(...ids));
    await batch.processSuspended(handle, save);
    expect(new Set(handled).size).toBe(await prisma.user.count({ where: { status: 'SUSPENDED' } }));
    expect(saved.at(-1)).toBeNull();

    const resumed: number[] = [];
    await batch.processSuspended(
      (ids) => Promise.resolve(void resumed.push(...ids)),
      () => Promise.resolve(),
      saved[0],
    );
    expect(resumed).toEqual(handled.slice(3));
  });
});
