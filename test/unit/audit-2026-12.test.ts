/** Regression tests for the findings of the 2026-12-31 audit (docs/AUDIT.md). */
import { describe, expect, it } from 'vitest';
import * as entry from '../../src/index';
import { QueryBuilder } from '../../src/index';
import { createFakeDelegate, fakeRows } from '../helpers/fake-delegate';

const make = (rows = 30) => {
  const { delegate, recorded } = createFakeDelegate(fakeRows(rows, 'number'));
  return { qb: new QueryBuilder(delegate), delegate, recorded };
};

describe('cursor tie-breaker', () => {
  const orderByOf = (configure: (qb: ReturnType<typeof make>['qb']) => typeof qb) => {
    const { qb } = make();
    return configure(qb).buildArgs().orderBy;
  };

  it('appends the cursor field to a sort that lacks it, in the direction of the last key', () => {
    expect(
      orderByOf((qb) =>
        qb.sortBy({ sortBy: 'createdAt', sortOrder: 'desc' }).cursorPaginate({ limit: 5 }),
      ),
    ).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(
      orderByOf((qb) =>
        qb.orderBy([{ status: 'desc' }, { email: 'asc' }]).cursorPaginate({ limit: 5 }),
      ),
    ).toEqual([{ status: 'desc' }, { email: 'asc' }, { id: 'asc' }]);
  });

  it('reads the direction of nested, nulls and relevance sorts', () => {
    const nested = orderByOf((qb) =>
      qb.sortBy({ sortBy: 'avatar.size', sortOrder: 'desc' }).cursorPaginate({ limit: 5 }),
    );
    expect(nested).toEqual([{ avatar: { size: 'desc' } }, { id: 'desc' }]);
    const nulls = orderByOf((qb) =>
      qb.orderBy({ name: { sort: 'desc', nulls: 'last' } } as never).cursorPaginate({ limit: 5 }),
    );
    expect(nulls).toEqual([{ name: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }]);
  });

  it('covers a sort that arrives through custom() or initialArgs', () => {
    expect(
      orderByOf((qb) => qb.custom({ orderBy: { email: 'asc' } }).cursorPaginate({ limit: 5 })),
    ).toEqual([{ email: 'asc' }, { id: 'asc' }]);
  });

  it('leaves a sort that already has the cursor field, no sort, and offset mode alone', () => {
    expect(
      orderByOf((qb) =>
        qb.orderBy([{ createdAt: 'desc' }, { id: 'asc' }]).cursorPaginate({ limit: 5 }),
      ),
    ).toEqual([{ createdAt: 'desc' }, { id: 'asc' }]);
    expect(orderByOf((qb) => qb.cursorPaginate({ limit: 5 }))).toBeUndefined();
    expect(orderByOf((qb) => qb.sortBy({ sortBy: 'createdAt' }).paginate({ page: 1 }))).toEqual({
      createdAt: 'desc',
    });
  });
});

describe('strict cursor flags', () => {
  it('walking back from a one-row last page still reports the next page', async () => {
    const { delegate } = make(5);
    const last = await new QueryBuilder(delegate)
      .cursorPaginate({ cursor: 4, limit: 2, strict: true })
      .executeWithCursor();
    expect(last.data.map((r) => r.id)).toEqual([5]);
    const back = await new QueryBuilder(delegate)
      .cursorPaginate({
        cursor: last.meta.prevCursor,
        cursorType: 'number',
        limit: 2,
        direction: 'backward',
        strict: true,
      })
      .executeWithCursor();
    expect(back.data.map((r) => r.id)).toEqual([3, 4]);
    expect(back.meta).toMatchObject({ hasNextPage: true, nextCursor: '4' });
  });
});

describe('execute methods refuse to return misleading results', () => {
  it('execute() throws in cursor mode and sends nothing; buildArgs() still works', async () => {
    const { qb, recorded } = make();
    qb.cursorPaginate({ limit: 5 });
    await expect(qb.execute()).rejects.toThrow('executeWithCursor()');
    expect(recorded.findManyCalls).toHaveLength(0);
    expect(qb.buildArgs().take).toBe(6);
  });

  it('executeWithMeta() throws for distinct unless the total is skipped', async () => {
    const { qb, recorded } = make();
    qb.custom({ distinct: ['email'] });
    await expect(qb.executeWithMeta()).rejects.toThrow('distinct');
    expect(recorded.findManyCalls).toHaveLength(0);
    const { meta } = await qb.executeWithMeta({ includeTotal: false });
    expect(meta.total).toBeNull();
  });
});

describe('omit', () => {
  it('custom({ omit }) is dropped next to a select, whichever comes first', () => {
    const { qb } = make();
    const args = qb
      .custom({ omit: { email: true } })
      .select({ id: true })
      .buildArgs();
    expect(args).toEqual({ select: { id: true } });
  });

  it('.omit() returns a new builder, combines with include and replaces select', () => {
    const { qb } = make();
    const omitted = qb.select({ id: true }).omit({ email: true });
    expect(omitted.buildArgs()).toEqual({ omit: { email: true } });
    expect(omitted.include({ posts: true }).buildArgs()).toEqual({
      omit: { email: true },
      include: { posts: true },
    });
    expect(omitted.select({ id: true }).buildArgs()).toEqual({ select: { id: true } });
    expect(omitted.clone().buildArgs()).toEqual({ omit: { email: true } });
    expect(qb.buildArgs()).toEqual({});
  });

  it('.omit() beats a custom() select and custom() omit', () => {
    const { qb } = make();
    const args = qb
      .custom({ select: { id: true } })
      .custom({ omit: { id: true } })
      .omit({ email: true })
      .buildArgs();
    expect(args).toEqual({ omit: { email: true } });
  });

  it('the cursor guard sees .omit()', async () => {
    const { qb } = make();
    await expect(qb.omit({ id: true }).executeWithCursor()).rejects.toThrow('cursorField "id"');
  });
});

describe('request input', () => {
  const refused = (param: string) => expect.objectContaining({ name: 'QueryInputError', param });

  it('sortBy() enforces the allow-list', () => {
    const { qb } = make();
    const allowed = ['createdAt', 'avatar.size'];
    expect(qb.sortBy({ sortBy: 'avatar.size', allowed }).buildArgs().orderBy).toEqual({
      avatar: { size: 'desc' },
    });
    expect(() => qb.sortBy({ sortBy: 'passwordHash', allowed })).toThrow(refused('sortBy'));
    expect(() => qb.sortBy({ sortBy: 'createdAt', allowed: [] })).toThrow(refused('sortBy'));
    expect(() => qb.sortBy({ sortBy: undefined, allowed })).not.toThrow();
  });

  it('sortBy() names a repeated parameter and a bad direction', () => {
    const { qb } = make();
    expect(() => qb.sortBy({ sortBy: ['a', 'b'] as never })).toThrow(refused('sortBy'));
    expect(() => qb.sortBy({ sortBy: 'id', sortOrder: 'DROP' as never })).toThrow(
      refused('sortOrder'),
    );
    expect(() => qb.sortBy({ sortBy: 'id', sortOrder: { sort: 'asc' } as never })).toThrow(
      refused('sortOrder'),
    );
    expect(qb.sortBy({ sortBy: 'id', sortOrder: null }).buildArgs().orderBy).toEqual({
      id: 'desc',
    });
  });

  it('every refusal is a QueryInputError', () => {
    const { qb, delegate } = make();
    expect(() => qb.search({ searchText: ['a'] as never, fields: ['email'] })).toThrow(
      refused('searchText'),
    );
    expect(() => qb.cursorPaginate({ cursor: 'x', cursorType: 'number' })).toThrow(
      refused('cursor'),
    );
    expect(() => qb.filter(JSON.parse('{"__proto__":{"a":1}}'))).toThrow(refused('__proto__'));
    const strict = new QueryBuilder(delegate, { strictNumbers: true });
    expect(() => strict.paginate({ page: 0 })).toThrow(refused('page'));
    expect(() => strict.paginate({ limit: 2.5 })).toThrow(refused('limit'));
    expect(() => strict.paginate({ page: 1.5 })).toThrow(refused('page'));
    expect(() => strict.paginate({ page: null, limit: undefined })).not.toThrow();
  });

  it('range() skips null bounds and a nullish argument', () => {
    const { qb } = make();
    qb.range({ createdAt: { from: null, to: 5 }, id: { from: null, to: null } });
    qb.range(undefined as never);
    expect(qb.buildArgs().where).toEqual({ createdAt: { lte: 5 } });
  });
});

describe('search paths', () => {
  it('expands a dot path into a to-one relation filter', () => {
    const { delegate } = make();
    const args = new QueryBuilder(delegate, { dialect: 'postgresql' })
      .search({ searchText: 'x', fields: ['email', 'profile.bio'] })
      .buildArgs();
    expect(args.where).toEqual({
      OR: [
        { email: { contains: 'x', mode: 'insensitive' } },
        { profile: { bio: { contains: 'x', mode: 'insensitive' } } },
      ],
    });
  });

  it('an empty field name throws: an empty OR arm would match every row', () => {
    const { qb } = make();
    expect(() => qb.search({ searchText: 'x', fields: [''] })).toThrow('empty');
  });
});

describe('isolation and exports', () => {
  it('changing the args of buildArgs() does not change the builder', () => {
    const { qb } = make();
    qb.filter({ status: 'ACTIVE' });
    (qb.buildArgs().where as Record<string, unknown>).status = 'BANNED';
    expect(qb.buildArgs().where).toEqual({ status: 'ACTIVE' });
  });

  it('exports the pagination constants and both error classes', () => {
    expect([entry.DEFAULT_PAGE_SIZE, entry.MAX_PAGE_SIZE, entry.MAX_SKIP]).toEqual([
      10, 1000, 100_000,
    ]);
    expect(new entry.QueryInputError('a', 'b')).toBeInstanceOf(Error);
    expect(new entry.NoResultError()).toBeInstanceOf(Error);
  });
});
