---
title: 'Dynamic filters and case-insensitive search in Prisma'
description: 'Build a Prisma where object from optional parameters with search, filter, range and where. undefined is ignored, null is kept, everything is AND-ed.'
---

# Filtering and search

Four methods add conditions. They are combined with AND.

| Method     | Use it for                            | Prisma condition    |
| ---------- | ------------------------------------- | ------------------- |
| `search()` | one text in any of several fields     | `OR` of `contains`  |
| `filter()` | equality and operators on fields      | the object you pass |
| `range()`  | from/to bounds                        | `gte`, `lte`        |
| `where()`  | anything else, relations, `OR`, `NOT` | the object you pass |

```ts
new QueryBuilder(prisma.user, { dialect: 'postgresql' })
  .search({ searchText: 'ada', fields: ['email', 'name'] })
  .filter({ role: 'ADMIN', status: undefined })
  .range({ createdAt: { from: new Date('2026-01-01') } })
  .buildArgs();

// { where: { AND: [
//     { OR: [{ email: { contains: 'ada', mode: 'insensitive' } },
//            { name: { contains: 'ada', mode: 'insensitive' } }] },
//     { role: 'ADMIN' },
//     { createdAt: { gte: 2026-01-01T00:00:00.000Z } },
// ] } }
```

## search

Matches rows where **any** field contains the text. Spaces around the text are removed, and an empty text
adds no condition.

- Fields must be strings in the database. Reach a to-one relation with a dot path: `'profile.bio'`.
- Case is ignored when the [dialect](./dialects.md) is set correctly.
- A value that is not a string, such as the array from `?q=a&q=b`, throws a `QueryInputError`.
- On SQL databases `%` and `_` in the text match any characters, because Prisma does not escape them.

For large tables, read about [text search and indexes](./performance.md#text-search).

## filter

Takes the same object as Prisma's `where`, with `undefined` allowed for every key:

```ts
.filter({ status: 'ACTIVE', views: { gte: 100 }, deletedAt: null })
```

`undefined` is dropped at the top level. `null` means "is null".

::: danger Request values can hold operators
`filter({ role: req.query.role })` compiles, but Express turns `?role[not]=ADMIN` into
`{ not: 'ADMIN' }`. [Validate first](../examples/validation.md#check-filter-values).
:::

## range

```ts
.range({
  createdAt: { from: start, to: end }, // gte and lte
  'profile.followers': { from: 100 }, // to-one relation
})
```

A bound that is `undefined` or `null` is skipped. Bounds can be numbers, bigints, strings or dates.

## where

The full Prisma condition, typed for your model:

```ts
.where({
  OR: [{ status: 'SUSPENDED' }, { name: null }],
  posts: { some: { status: 'PUBLISHED' } },
})
```

## Conditions that always apply

`initialArgs.where` comes first and cannot be replaced, not even by `custom({ where })`:

```ts
new QueryBuilder(prisma.user, { initialArgs: { where: { deletedAt: null } } });
```

See [Soft delete and tenants](../examples/multi-tenant.md).

## Related

- [Search and filter examples](../examples/search-and-filter.md)
- [API: search](../api/query-builder.md#search), [filter](../api/query-builder.md#filter),
  [range](../api/query-builder.md#range), [where](../api/query-builder.md#where)
