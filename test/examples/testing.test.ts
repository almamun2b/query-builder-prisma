/** The code of docs/examples/testing.md. */
import { afterEach, expect, it } from 'vitest';
import {
  configQueryBuilder,
  QueryBuilder,
  resetDialectConfig,
  type PrismaModelDelegate,
} from 'query-builder-prisma';
import { usersOf } from '../../examples/multi-tenant';

// #region build-args
it('always scopes users to the tenant', () => {
  const args = usersOf({ tenantId: 'acme' }).filter({ role: 'ADMIN' }).buildArgs();

  expect(args.where).toEqual({
    AND: [{ tenantId: 'acme', deletedAt: null }, { role: 'ADMIN' }],
  });
});
// #endregion build-args

// #region fake-delegate
interface Item {
  id: number;
  name: string;
}
const listItems = (
  items: PrismaModelDelegate & {
    findMany(args?: { orderBy?: { id?: 'asc' | 'desc' } }): Promise<Item[]>;
  },
) => new QueryBuilder(items).sortBy({ sortBy: 'id' }).paginate({ page: 2 }).executeWithMeta();

it('returns the page and the total', async () => {
  const calls: unknown[] = [];
  const items = {
    findMany: (args?: object) => {
      calls.push(args);
      return Promise.resolve([{ id: 1, name: 'one' }]);
    },
    count: () => Promise.resolve(11),
  };

  const { meta, data } = await listItems(items);

  expect(meta).toEqual({ page: 2, limit: 10, total: 11, totalPage: 2 });
  expect(data).toHaveLength(1);
  expect(calls).toEqual([{ orderBy: { id: 'desc' }, take: 10, skip: 10 }]);
});
// #endregion fake-delegate

// #region reset
afterEach(() => {
  resetDialectConfig();
});

it('searches without regard to case on PostgreSQL', () => {
  configQueryBuilder({ dialect: 'postgresql' });
  // …
});
// #endregion reset
