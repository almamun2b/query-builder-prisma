---
title: 'Dynamic orderBy in Prisma: sort by a parameter'
description: 'Sort Prisma queries by a request parameter with an allow-list, by relation fields and by several keys, and keep pages stable with a tie-breaker.'
---

# Sorting

## sortBy: one key

```ts
.sortBy({ sortBy: 'createdAt' }) // orderBy: { createdAt: 'desc' }
.sortBy({ sortBy: 'profile.followers', sortOrder: 'asc' }) // to-one relation
```

- The default order is `'desc'`, newest first. SQL defaults to ascending.
- Without `sortBy` (or with an empty string) nothing happens.
- A `sortOrder` other than `'asc'` or `'desc'` throws a `QueryInputError`.

### When the field comes from a request

Pass `allowed`:

```ts
.sortBy({ sortBy: query.sort, sortOrder: query.order, allowed: ['createdAt', 'email'] })
```

A field outside the list throws a `QueryInputError`, which you [answer with a 400](../examples/validation.md).
Without the list, a client can sort by any column, `passwordHash` included, and read information out of
the order.

## orderBy: the full Prisma shape

```ts
.orderBy([{ role: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }])
.orderBy({ name: { sort: 'asc', nulls: 'last' } })
.orderBy({ posts: { _count: 'desc' } })
```

The last call to `sortBy()` or `orderBy()` counts. Both beat `custom({ orderBy })`.

## Equal values and pages

When rows share a sort value, a database may return them in a different order for each query. Across
pages, that shows some rows twice and others never.

- **Cursor pagination**: the builder adds the cursor field as the last key.
- **Offset pagination**: add a unique key yourself.

```ts
.orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
```

An index on the same columns in the same order keeps this fast. See [Performance](./performance.md).

## Related

- [Sorting examples](../examples/sorting.md)
- [API: sortBy](../api/query-builder.md#sortby), [orderBy](../api/query-builder.md#orderby)
