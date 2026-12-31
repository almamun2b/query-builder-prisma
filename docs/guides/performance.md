---
title: 'Prisma pagination performance: indexes and measurements'
description: 'Why deep Prisma pages get slow and how to fix it: composite indexes, cursors instead of skip, no needless COUNT, trigram search and selected fields.'
---

# Performance and indexes

The builder itself costs about 1.3 µs for a query with a search, two filters, a sort and a page. The
database decides the rest, and these are the points that matter.

## Cursor pagination

A sort on a column with equal values, without a unique last key, makes Prisma read **all remaining rows**
for every page. The builder adds that key. The effect on 20,000 rows, for one page of 20 in the middle:

| Prisma | Database   | Without tie-breaker | With tie-breaker (this package) |
| ------ | ---------- | ------------------- | ------------------------------- |
| 5      | SQLite     | 25.3 ms             | 2.6 ms                          |
| 6      | SQLite     | 22.6 ms             | 2.8 ms                          |
| 7      | SQLite     | 15.9 ms             | 3.9 ms                          |
| 5      | PostgreSQL | 22.2 ms             | 4.1 ms                          |
| 7      | PostgreSQL | 15.7 ms             | 4.0 ms                          |

The first column grows with the table. The second does not have to, given an index.

## Index the sort

Put the filter columns with equality first, then the sort columns, then the cursor field:

```prisma
model Post {
  // where status = ? order by publishedAt desc, id desc
  @@index([status, publishedAt, id])
}
```

A database can read one index in both directions, so `asc` and `desc` share it. That holds only if all sort
keys go the same way. The added tie-breaker therefore copies the direction of the key before it.

## Do not count when you do not show it

`executeWithMeta()` runs a `COUNT` over every matching row. On large tables that can take longer than the page
itself:

```ts
await query.executeWithMeta({ includeTotal: false });
```

## Deep pages

`skip: 90000` makes the database read 90,000 rows and discard them. The builder stops at 100,000 skipped
rows. If people really page that far, or a crawler does, use [cursors](./cursor-pagination.md).

## Text search

`search()` becomes `LIKE '%text%'`, and a normal index cannot serve that. It is fine for some ten
thousand rows. Beyond that:

- **PostgreSQL**: a trigram index makes the same query fast, with no change in your code.

  ```sql
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX user_name_trgm ON "User" USING gin (name gin_trgm_ops);
  ```

- **Any database**: narrow the rows first with an indexed `filter()`, such as the tenant.
- **Search as a feature**: use full-text search or a search engine, and load the rows by id with
  `filter({ id: { in: ids } })`.

## Load less

- `select()` the columns the page shows, above all when the table has large text or JSON columns.
- Limit included lists: `include({ posts: { take: 3 } })`.
- Count relations with `_count` instead of loading them.

## See what runs

```ts
const prisma = new PrismaClient({ log: ['query'] });
console.dir(query.buildArgs(), { depth: null });
```

Take the SQL and run it with `EXPLAIN ANALYZE`. A sequential scan or a separate sort step on a large table
means that an index is missing.

::: details How the numbers were measured
20,000 rows with many equal `createdAt` values, page size 20, a cursor in the middle, and the median of repeated
runs on one machine with a local database. Read them as a ratio, not as an absolute time.
:::

## Related

- [Cursor pagination](./cursor-pagination.md)
- [Sorting](./sorting.md)
