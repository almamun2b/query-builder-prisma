---
title: 'Cursor pagination in Prisma without lost rows'
description: 'Keyset pagination for Prisma: next and previous cursors, sorting by any column with a unique tie-breaker, Int and BigInt ids, and exact page flags.'
---

# Cursor pagination

A cursor marks the last row a client has seen. The next page starts after it, so deep pages are as fast
as the first one and new rows do not shift the list.

```ts
const { meta, data } = await new QueryBuilder(prisma.post)
  .sortBy({ sortBy: 'publishedAt', sortOrder: 'desc' })
  .cursorPaginate({ cursor: query.cursor, limit: 20 })
  .executeWithCursor();

// meta: { limit: 20, nextCursor: 'post_42', prevCursor: null,
//         hasNextPage: true, hasPrevPage: false }
```

Send `meta.nextCursor` to the client and take it back as `cursor`. Keep the filters and the sort the same
between pages: a cursor is a position in one particular list.

## The sort and the cursor are two things

- **`sortBy()`** decides the order. Any column will do.
- **`cursorField`** identifies a row. It must be **unique**: Prisma refuses any other column. The default
  is `id`, and that is almost always right.

So for a feed by date, sort by `publishedAt` and leave the cursor on `id`. Do not use the date as the
cursor.

### Why the tie-breaker matters

Two posts can have the same `publishedAt`. The order between them is then undefined, and "after post 42" has
no fixed meaning. The builder adds the cursor field as the last sort key:

```ts
orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }];
```

What happens without it, measured on real Prisma clients:

- **Lost rows.** On PostgreSQL, walking 1,003 rows with many equal values returned 647 different rows. 356
  never appeared.
- **No `LIMIT`.** Prisma cannot tell where the page ends, so it reads all remaining rows into memory and cuts
  the page there. [Measurements](./performance.md#cursor-pagination)

## Go back

```ts
.cursorPaginate({ cursor: meta.prevCursor, direction: 'backward', limit: 20 })
```

The rows keep the configured order, so you can show them as they are. `direction: 'backward'` without a
cursor returns the last page.

## Numeric, BigInt and date cursors

Cursors in `meta` are strings, because they travel through URLs and JSON. Say what the column holds:

| Column                | `cursorType`         |
| --------------------- | -------------------- |
| `String` (cuid, uuid) | `'string'` (default) |
| `Int`                 | `'number'`           |
| `BigInt`              | `'bigint'`           |
| `DateTime @unique`    | `'date'`             |

A cursor that cannot be converted throws a `QueryInputError` before any query is sent. `null` and `''` mean
the first page.

## Are the page flags exact?

`hasNextPage` going forward is always exact: the builder fetches one row more than the page.

The flag for the side you came from assumes that the previous rows still exist. That is wrong only when
they were deleted or filtered out in the meantime. For exact flags in every case, use `strict: true`. It
sends one extra query, for one row, only when the cursor row itself is gone.

## What if the cursor row changes?

| Since the last page, the cursor row… | Result                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------- |
| is unchanged                         | the next page                                                             |
| no longer matches the filter         | the next page, complete. Plain `cursor` with `skip: 1` would lose one row |
| has a new sort value                 | the page after its new position                                           |
| was deleted                          | an empty page: Prisma cannot find the position. Start from the first page |

## Projections

The cursor is read from the rows, so `cursorField` must be in the result. `select({ title: true })` without `id`
throws an error that says so.

## Related

- [Infinite scroll and feed examples](../examples/cursor-pagination.md)
- [Indexes and measurements](./performance.md#cursor-pagination)
- [API: cursorPaginate](../api/query-builder.md#cursorpaginate)
