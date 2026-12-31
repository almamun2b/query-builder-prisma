---
title: 'QueryBuilder API reference'
description: 'Every method of QueryBuilder with its parameters, defaults and errors: search, filter, range, sortBy, paginate, cursorPaginate, select, execute.'
---

# QueryBuilder

```ts
import { QueryBuilder } from 'query-builder-prisma';
```

A builder describes one query. Methods that build return a builder, and methods that execute return a promise.
Create a new builder for each query.

| Build                                                                                                                                                                                                                                                                           | Execute                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [search](#search) · [filter](#filter) · [range](#range) · [where](#where) · [sortBy](#sortby) · [orderBy](#orderby) · [paginate](#paginate) · [cursorPaginate](#cursorpaginate) · [select](#select) · [include](#include) · [omit](#omit) · [custom](#custom) · [clone](#clone) | [execute](#execute) · [executeWithMeta](#executewithmeta) · [executeWithCursor](#executewithcursor) · [first](#first) · [firstOrThrow](#firstorthrow) · [count](#count) · [buildArgs](#buildargs) |

## constructor

```ts
new QueryBuilder(delegate, options?)
```

| Option          | Type            | Default       | Meaning                                                                                       |
| --------------- | --------------- | ------------- | --------------------------------------------------------------------------------------------- |
| `dialect`       | `string`        | global config | the database, see [Databases](../guides/dialects.md)                                          |
| `initialArgs`   | `findMany` args | –             | defaults for the query. Its `where` always applies                                            |
| `strictNumbers` | `boolean`       | `false`       | throw on [page numbers out of range](../guides/pagination.md#limits) instead of clamping them |

`delegate` is a Prisma model such as `prisma.user`, from a transaction or an extended client too.

## search

```ts
search({ searchText?: string | null, fields: string[] })
```

Adds one condition: any of `fields` contains `searchText`, ignoring case where the database allows it.

- Fields are string columns, or dot paths to a to-one relation (`'profile.bio'`).
- `undefined`, `null`, an empty text or only spaces adds nothing.
- **Throws** `QueryInputError` when `searchText` is not a string.

[Guide](../guides/filtering.md#search) · [Examples](../examples/search-and-filter.md)

## filter

```ts
filter({ role: 'ADMIN', status: undefined, views: { gte: 10 } });
```

Adds a Prisma `where` object whose top-level `undefined` values are dropped. Values can be Prisma operators, so
[validate request input](../examples/validation.md#check-filter-values).

## range

```ts
range({ createdAt: { from, to }, 'profile.followers': { from: 100 } });
```

Adds `gte` for `from` and `lte` for `to`. Bounds are numbers, bigints, strings or dates. A bound that is `undefined` or
`null` is skipped. Keys can be dot paths to a to-one relation.

## where

```ts
where({ OR: [{ name: null }, { posts: { none: {} } }] });
```

Adds any Prisma condition, typed for the model.

## sortBy

```ts
sortBy({ sortBy?: string | null, sortOrder?: 'asc' | 'desc' | null, allowed?: string[] })
```

Sorts by one field or dot path. The default order is `'desc'`. Without `sortBy` it does nothing.

- **Throws** `QueryInputError` when the field is not in `allowed`, when it is not a string, or when `sortOrder` is
  something else.

[Guide](../guides/sorting.md) · [Examples](../examples/sorting.md)

## orderBy

```ts
orderBy([{ role: 'asc' }, { createdAt: 'desc' }]);
```

Sets the full Prisma `orderBy`. Of `sortBy()` and `orderBy()`, the last call counts.

## paginate

```ts
paginate({ page?: number | string | null, limit?: number | string | null })
```

Page numbers, starting at 1. Defaults: page 1, limit 10. The limit is at most 1,000, and at most 100,000 rows are
skipped.

- **Throws** `QueryInputError` for values out of range, with `strictNumbers` only.

[Guide](../guides/pagination.md) · [Examples](../examples/offset-pagination.md)

## cursorPaginate

```ts
cursorPaginate({ cursor?, cursorType?, limit?, direction?, cursorField?, strict? })
```

| Option        | Type                                         | Default     | Meaning                                                                                                     |
| ------------- | -------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------- |
| `cursor`      | `string \| number \| bigint \| Date \| null` | first page  | `meta.nextCursor` or `meta.prevCursor` from another page                                                    |
| `cursorType`  | `'string' \| 'number' \| 'bigint' \| 'date'` | `'string'`  | what the cursor column holds                                                                                |
| `limit`       | `number \| string`                           | 10          | page size, at most 1,000                                                                                    |
| `direction`   | `'forward' \| 'backward'`                    | `'forward'` | `'backward'` returns the rows before the cursor                                                             |
| `cursorField` | `string`                                     | `'id'`      | a unique column. It does not have to be the sort column                                                     |
| `strict`      | `boolean`                                    | `false`     | make both [page flags](../guides/cursor-pagination.md#are-the-page-flags-exact) exact, even after deletions |

- **Throws** `QueryInputError` when the cursor does not fit `cursorType`.

Run it with [`executeWithCursor()`](#executewithcursor). It beats `paginate()` when both are set.

[Guide](../guides/cursor-pagination.md) · [Examples](../examples/cursor-pagination.md)

## select

```ts
select({ id: true, profile: { select: { city: true } } });
```

Returns a **new builder** whose rows have only these fields. Clears `include()` and `omit()`.

## include

```ts
include({ profile: true, posts: { take: 3 } });
```

Returns a **new builder** whose rows also have these relations. Clears `select()`.

## omit

```ts
omit({ passwordHash: true });
```

Returns a **new builder** whose rows lack these fields. Clears `select()`. Needs Prisma 6.2 or later.

[Guide to projections](../guides/projections.md) · [Examples](../examples/projections.md)

## custom

```ts
custom({ distinct: ['tenantId'] });
```

Merges any `findMany` options. A `where` is AND-ed. Every other option loses to the matching method. With a `select` or
`include` it returns a new builder with the matching type.

## clone

```ts
const admins = base.clone().filter({ role: 'ADMIN' });
```

Returns an independent copy.

## execute

```ts
const rows = await query.execute();
```

Runs `findMany` and returns the rows.

- **Throws** after `cursorPaginate()`. Use [`executeWithCursor()`](#executewithcursor).

## executeWithMeta

```ts
const { meta, data } = await query.executeWithMeta({ includeTotal?: boolean });
// meta: { page, limit, total, totalPage }
```

Runs `findMany` and `count` in parallel. Without `paginate()` it returns page 1 with 10 rows. With
`includeTotal: false` it skips the count, and `total` and `totalPage` are `null`.

- **Throws** after `cursorPaginate()`, and for a `distinct` query unless `includeTotal` is `false`.

## executeWithCursor

```ts
const { meta, data } = await query.executeWithCursor();
// meta: { limit, nextCursor, prevCursor, hasNextPage, hasPrevPage }
```

Runs the cursor query. Rows are in the configured order in both directions. Without `cursorPaginate()` it returns the
first page.

- **Throws** when the projection leaves out `cursorField`, or a row has no value in it.

## first

```ts
const user = await query.first(); // row or null
```

Returns the first row of the whole result. Pagination is ignored.

## firstOrThrow

Like `first()`, but **throws** [`NoResultError`](./functions.md#errors) when nothing matches.

## count

```ts
const total = await query.count();
```

Counts the rows that match the conditions. Pagination and projections are ignored.

## buildArgs

```ts
const args = query.buildArgs();
await prisma.user.findMany(args);
```

Returns the `findMany` arguments and runs nothing. Good for logs, tests, and
[Prisma's own result type](../guides/projections.md#how-exact-are-the-types). With `cursorPaginate()` they fetch up to two
rows more than the page.
