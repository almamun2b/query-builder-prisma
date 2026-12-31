/**
 * Loads the built package the way a consumer does, through Node's own ESM and
 * CJS resolution of the package name, and runs one query on each copy. It uses
 * nothing but Node, so CI can run it on every Node version `engines` promises.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const NAME = 'query-builder-prisma';
const esm = await import(NAME);
const cjs = createRequire(import.meta.url)(NAME);

const delegate = {
  findMany: async (args) => [{ id: 1, args }],
  count: async () => 1,
};

for (const [format, pkg] of Object.entries({ esm, cjs })) {
  const { data, meta } = await new pkg.QueryBuilder(delegate, { dialect: 'postgresql' })
    .search({ searchText: 'a', fields: ['name'] })
    .sortBy({ sortBy: 'id', sortOrder: 'asc' })
    .paginate({ page: 2, limit: 10 })
    .executeWithMeta();
  assert.deepEqual(data[0].args.orderBy, { id: 'asc' }, format);
  assert.equal(data[0].args.skip, 10, format);
  assert.equal(meta.total, 1, format);
  assert.throws(
    () => new pkg.QueryBuilder(delegate).sortBy({ sortBy: 'x', allowed: ['id'] }),
    pkg.QueryInputError,
    format,
  );
}

// Both copies read one dialect store, even when an app loads ESM and CJS.
esm.configQueryBuilder({ dialect: 'postgresql' });
const args = new cjs.QueryBuilder(delegate)
  .search({ searchText: 'a', fields: ['name'] })
  .buildArgs();
assert.match(JSON.stringify(args), /insensitive/);

console.log(`smoke: ESM and CJS OK on Node ${process.versions.node}`);
