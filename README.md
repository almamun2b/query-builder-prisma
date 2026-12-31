# query-builder-prisma

[![npm version](https://img.shields.io/npm/v/query-builder-prisma.svg)](https://www.npmjs.com/package/query-builder-prisma)
[![CI](https://github.com/almamun2b/query-builder-prisma/actions/workflows/ci.yml/badge.svg)](https://github.com/almamun2b/query-builder-prisma/actions/workflows/ci.yml)
[![npm downloads](https://img.shields.io/npm/dm/query-builder-prisma.svg)](https://www.npmjs.com/package/query-builder-prisma)
[![license](https://img.shields.io/npm/l/query-builder-prisma.svg)](https://github.com/almamun2b/query-builder-prisma/blob/main/LICENSE)

**A type-safe, fluent query builder for Prisma list endpoints.** Turn request parameters into one typed
`findMany` call: search, filters, sorting, offset and cursor pagination, `select`, `include` and `omit`.

[**npm**](https://www.npmjs.com/package/query-builder-prisma) ·
[**Documentation**](https://almamun2b.github.io/query-builder-prisma/) ·
[**Live demo**](https://almamun2b.github.io/query-builder-prisma/demo) ·
[**Examples**](https://almamun2b.github.io/query-builder-prisma/examples/) ·
[**API**](https://almamun2b.github.io/query-builder-prisma/api/query-builder)

```bash
npm install query-builder-prisma
```

```ts
import { QueryBuilder } from 'query-builder-prisma';

// GET /users?q=ada&role=ADMIN&sort=createdAt&page=2
const { meta, data } = await new QueryBuilder(prisma.user, { dialect: 'postgresql' })
  .search({ searchText: q, fields: ['name', 'email'] }) // case-insensitive, any field
  .filter({ role }) // undefined adds no condition
  .range({ createdAt: { from, to } })
  .sortBy({ sortBy: sort, allowed: ['createdAt', 'name'] }) // anything else: QueryInputError
  .paginate({ page, limit: 20 })
  .select({ id: true, email: true })
  .executeWithMeta();

// meta: { page: 2, limit: 20, total: 142, totalPage: 8 }
// data: { id: number; email: string }[]
```

## Why use it

- **Cursor pages without lost rows.** Sort by any column and keep `id` as the cursor. The builder adds the
  tie-breaker that plain Prisma code usually forgets: without it, walking 1,003 rows with equal sort
  values on PostgreSQL returned only 647 different rows.
- **Search that works on your database.** `mode: 'insensitive'` is sent only where Prisma accepts it.
- **Safe input handling.** Allow-lists for sort fields, limits on page sizes, and one error class to map to
  a 400 response.
- **Exact result types**, relations included, like Prisma's own.
- **No dependencies and no Prisma import.** 4.7 kB minified and compressed, and about 1.3 µs per query.

## Compatibility

| Area      | Supported                                                                                                                                                                                       |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prisma    | Client **5, 6 and 7**, tested in CI on SQLite and PostgreSQL. [Prisma 8](https://almamun2b.github.io/query-builder-prisma/guides/prisma-versions) replaced `findMany` and is **not supported**. |
| Databases | PostgreSQL, MySQL, MariaDB, SQLite, SQL Server, CockroachDB, MongoDB                                                                                                                            |
| Runtimes  | Node.js 18 and later, Bun, Deno, Cloudflare Workers, Vercel                                                                                                                                     |
| Modules   | ESM and CommonJS with type declarations. TypeScript 5 or later for inference                                                                                                                    |

## Common tasks

**Infinite scroll**

```ts
const { meta, data } = await new QueryBuilder(prisma.post)
  .sortBy({ sortBy: 'publishedAt', sortOrder: 'desc' })
  .cursorPaginate({ cursor: req.query.cursor, limit: 20 }) // meta.nextCursor from the last page
  .executeWithCursor();
```

For an `Int` or `BigInt` id, add `cursorType: 'number'` or `'bigint'`.
[Cursor pagination](https://almamun2b.github.io/query-builder-prisma/guides/cursor-pagination)

**A condition that no later call can remove**

```ts
const activeUsers = () =>
  new QueryBuilder(prisma.user, { initialArgs: { where: { deletedAt: null } } });
```

[Soft delete and tenants](https://almamun2b.github.io/query-builder-prisma/examples/multi-tenant)

**The dialect, once for the whole app**

```ts
import { configQueryBuilder } from 'query-builder-prisma';

configQueryBuilder({ dialect: 'postgresql' });
```

Set it. Without a dialect, `search()` is case-sensitive on PostgreSQL, CockroachDB and MongoDB.
[Databases](https://almamun2b.github.io/query-builder-prisma/guides/dialects)

**Something the builder has no method for**

```ts
const args = query.buildArgs(); // the assembled arguments, nothing is sent
await prisma.user.findMany(args); // with Prisma's own result type
```

More: [Next.js, NestJS, Express, Fastify and Hono](https://almamun2b.github.io/query-builder-prisma/framework-recipes) ·
[validation and errors](https://almamun2b.github.io/query-builder-prisma/examples/validation) ·
[GraphQL Relay](https://almamun2b.github.io/query-builder-prisma/examples/graphql-relay) ·
[exports and batch jobs](https://almamun2b.github.io/query-builder-prisma/examples/export-and-batch) ·
[testing](https://almamun2b.github.io/query-builder-prisma/examples/testing)

> **Validate request values before `filter()`.** It accepts Prisma operators, and Express parses
> `?role[not]=ADMIN` into one. [How](https://almamun2b.github.io/query-builder-prisma/examples/validation)

## Behavior contracts

What you can rely on. The tests pin each of these.

<!-- #region contracts -->

### Conditions

- Conditions from `search()`, `filter()`, `range()`, `where()`, `custom({ where })` and
  `initialArgs.where` are AND-ed. None of them replaces another.
- `filter()` and `where()` drop top-level `undefined` values. `null` is a value and is kept.
  `custom()` and `initialArgs` drop `undefined` at any depth.
- `range()` skips a bound that is `undefined` or `null`. Bounds are inclusive.
- `search()` adds nothing when the text is empty or only spaces. A text that is not a string throws.
- The keys `__proto__`, `constructor` and `prototype` throw. They are never dropped silently, because a
  dropped condition would return more rows.

### Precedence

- An explicit method beats the same option from `custom()` or `initialArgs`, in any call order.
- Of `sortBy()` and `orderBy()`, the last call counts.
- One projection is sent: `select()` clears `include()` and `omit()`, and the other way around.
  `include()` and `omit()` combine. `select` is never sent next to `include` or `omit`.
- Cursor pagination beats offset pagination when both are configured. The active mode owns `cursor`,
  `skip` and `take`, so raw values from `custom()` do not leak in.

### Sorting

- `sortBy()` sorts descending unless `sortOrder` is `'asc'`. Any other `sortOrder` throws.
- With `allowed`, a field outside the list throws a `QueryInputError`.

### Offset pagination

- `limit` is clamped to 1–1,000 and defaults to 10. A page below 1 becomes page 1. Numeric strings
  are read as numbers.
- A page beyond 100,000 skipped rows is empty, and `meta.page` still names the requested page.
- With `strictNumbers`, all of these throw a `QueryInputError` instead, and so do fractions.
- `executeWithMeta()` runs `count` and `findMany` in parallel. `{ includeTotal: false }` skips the count, and
  `total` and `totalPage` are `null`.
- `executeWithMeta()` throws after `cursorPaginate()`, and for a `distinct` query unless `includeTotal` is
  `false`.

### Cursor pagination

- Rows come back in the configured sort order in both directions.
- When the sort does not contain `cursorField`, it is added as the last sort key, in the direction of the
  key before it. Without any sort, nothing is added.
- The cursor row is fetched and removed by value. A row that no longer matches the filter therefore
  does not cost you its successor.
- `meta.nextCursor` and `meta.prevCursor` are strings or `null`. Dates are written as ISO 8601.
  `cursorType` converts them back. A cursor that cannot be converted throws before any query.
- A `cursor` of `null`, `undefined` or `''` means the first page.
- `hasNextPage` going forward and `hasPrevPage` going backward are always exact. The flag for the side you
  came from assumes that rows are still there. `strict: true` makes it exact too, with one extra one-row
  query only when the cursor row is gone.
- `executeWithCursor()` throws when the projection leaves out `cursorField`.
- `execute()` throws after `cursorPaginate()`. `buildArgs()` still returns the arguments, which fetch
  up to two rows more than the page.

### Instances

- One builder describes one query. Do not share an instance between requests.
- `select()`, `include()`, `omit()`, and `custom()` with a `select` or `include`, return a new
  builder. Other methods change the builder and return it. `clone()` copies it.
- Execute methods do not change the builder.
- `first()` ignores pagination and returns the first row of the whole result.
- The global dialect is shared between the ESM and CommonJS copies of the package in one process.

<!-- #endregion contracts -->

## Known limitations

Each with what happens and what to do instead.

<!-- #region limitations -->

### Compatibility

- **Prisma 8 is not supported.** Its query API has no `findMany` and no `count`. Stay on Prisma 7 to use this
  package. See [Prisma versions](https://almamun2b.github.io/query-builder-prisma/guides/prisma-versions).
- **`omit()` needs Prisma 6.2 or later.** Earlier versions reject the argument, or need a preview flag.

### Input

- **`filter()` does not check values.** It accepts Prisma operators by design, and a query string can hold
  one. Validate request values first. See
  [Validation](https://almamun2b.github.io/query-builder-prisma/examples/validation).
- **Only `sortBy()` has an allow-list.** Field names for `range()`, `search()` and `cursorField` must come
  from your code, not from a request.
- **`search()` treats `%` and `_` as wildcards** on SQL databases, because Prisma does not escape them.
- **A field named `constructor` or `prototype` cannot be queried.** The names are refused.

### Pagination

- **A deleted cursor row gives an empty page.** Prisma cannot find the position. Start again from the
  first page. A row that only stopped matching the filter is not a problem.
- **The cursor must be one unique column.** Compound unique keys (`@@id([a, b])`) are not supported.
- **Offset pages can repeat rows when sort values are equal.** The tie-breaker is added for cursors
  only. End the sort with a unique field: `orderBy([{ createdAt: 'desc' }, { id: 'desc' }])`.
- **`total` and the rows come from two queries**, not one transaction. A row inserted in between can make
  them differ by one.
- **No total for `distinct` queries.** Prisma's `count` ignores `distinct`, so `executeWithMeta()` throws. Pass
  `{ includeTotal: false }`.

### Relations

- **Dot paths reach to-one relations only.** For a list relation, use
  `where({ posts: { some: { … } } })`.
- **`initialArgs.where` does not filter included relations.** Add a `where` inside the `include`.

### Types

- **Some projections are not reflected in the result type**: `select` or `include` in `initialArgs`,
  `custom({ omit })`, and any projection held in a variable with a wide type. The query is right, but the type
  can claim fields that were not returned. Use `select()`, `include()` and `omit()` with literals.
- **Default fields of a relation inside a list can be typed optional**, because the client-wide `omit`
  setting is not visible there. An explicit nested `select` is exact.
- **Without a generated client** (a hand-written delegate), relations missing from its row type are
  `unknown` and `_count: true` is `Record<string, number>`.
- **A subclass loses its own methods after `select()`, `include()`, `omit()` and `clone()`.** They return a
  plain `QueryBuilder`. Prefer a factory function to a subclass.

<!-- #endregion limitations -->

## Upgrading

0.4 fixes wrong results in cursor pagination and has a few breaking changes. See the
[migration guide](https://almamun2b.github.io/query-builder-prisma/guides/migration-0.4) and the
[changelog](https://github.com/almamun2b/query-builder-prisma/blob/main/CHANGELOG.md).

## Contributing

`npm run verify` runs lint, type checks, tests and the build. No Prisma or database is needed.
[CONTRIBUTING.md](https://github.com/almamun2b/query-builder-prisma/blob/main/CONTRIBUTING.md) ·
[ARCHITECTURE.md](https://github.com/almamun2b/query-builder-prisma/blob/main/ARCHITECTURE.md) ·
[SECURITY.md](https://github.com/almamun2b/query-builder-prisma/blob/main/SECURITY.md)

MIT licensed. Not affiliated with Prisma.
