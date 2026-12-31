---
title: 'Prisma query builder FAQ and troubleshooting'
description: 'Answers and fixes: Prisma pagination with total count, search that misses rows, Int cursors, repeated rows, optional filters and Prisma 8.'
---

# FAQ and troubleshooting

## Something is wrong

### Why does search() not find a row with different upper and lower case?

No dialect is configured, so `mode: 'insensitive'` is not sent. Call
`configQueryBuilder({ dialect: 'postgresql' })` once with your database. See [Databases](./guides/dialects.md).

### Why do I get "Argument cursor: Invalid value provided. Expected Int, provided String"?

Cursors are strings and your id is a number. Add `cursorType: 'number'`, or `'bigint'` for a `BigInt` id. See
[Int ids](./examples/cursor-pagination.md#int-ids).

### Why does Prisma reject my cursorField?

Prisma accepts only unique columns as a cursor. Leave `cursorField` on `id` and sort by the other column. See
[The sort and the cursor are two things](./guides/cursor-pagination.md#the-sort-and-the-cursor-are-two-things).

### Why are rows repeated or missing between pages?

With page numbers, rows with equal sort values can change places. End the sort with a unique field:
`orderBy([{ createdAt: 'desc' }, { id: 'desc' }])`. New rows also shift numbered pages. Cursor pagination has
neither problem.

### Why does select() have no effect?

It returns a new builder, and the old one is unchanged. Use the returned value: `query = query.select(…)` or one
chain.

### Why are results mixed up between requests?

One builder is shared between them. Create it inside the handler, or export a function that returns a new one.

### Why is an executeWithCursor() page empty?

Most likely the cursor row was deleted. Prisma cannot find the position and returns nothing. Start again from
the first page.

### Why does JSON.stringify fail with "Do not know how to serialize a BigInt"?

JSON has no `bigint`. Convert those columns to strings before you respond. The cursors in `meta` are strings
already.

## How do I…

### How do I paginate in Prisma with a total count?

Use `paginate({ page, limit })` and `executeWithMeta()`. It runs `findMany` and `count` in parallel and returns
the rows with `page`, `limit`, `total` and `totalPage`. See [Offset pagination](./guides/pagination.md).

### How do I build infinite scroll with Prisma?

Use `cursorPaginate({ cursor, limit })` and `executeWithCursor()`, and send `meta.nextCursor` back for the next
page. See [Infinite scroll](./examples/cursor-pagination.md#infinite-scroll).

### How do I add optional filters to a Prisma query?

Pass every parameter to `filter()`. The ones that are `undefined` add no condition. See
[Optional parameters](./examples/search-and-filter.md#optional-parameters).

### How do I do a case-insensitive search in Prisma on MySQL or SQLite?

`mode: 'insensitive'` throws there and is not needed. The default collation of MySQL, MariaDB and SQL Server
ignores case, and SQLite ignores it for A to Z. `search()` leaves the option out on these databases.

### How do I filter by a relation?

For a to-one relation use a dot path in `range()`, `search()` or `sortBy()`. For a list use
`where({ posts: { some: { … } } })`. See [List relations](./examples/search-and-filter.md#filter-by-a-list-relation).

## About the package

### Does it work with Prisma 8?

No. Prisma 8 replaced `findMany` and `count` with a different query API. Versions 5, 6 and 7 are supported. See
[Prisma versions](./guides/prisma-versions.md).

### Is it safe to pass request parameters directly?

Pagination, search text and sort fields with `allowed` are checked. Values for `filter()` are not, because it accepts
Prisma operators. Validate those first. See [Validation](./examples/validation.md).

### How is this different from writing findMany by hand?

It sends the same `findMany` call. It saves you the conditions for optional parameters, the parallel count, the
cursor arithmetic with its tie-breaker, the database differences in search, and the limits on page sizes. For a
query with fixed conditions, plain Prisma is simpler.

### How is this different from Kysely or Drizzle?

Those build SQL and replace Prisma's query API. This package keeps Prisma and assembles its arguments.

### Does it add overhead?

About 1.3 µs per query and 4.7 kB compressed. It has no dependencies.
