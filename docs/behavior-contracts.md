---
title: 'Behavior contracts'
description: 'The exact rules of query-builder-prisma: how conditions combine, which option wins, how numbers are clamped, and when cursor flags are exact.'
---

# Behavior contracts

What you can rely on. The tests pin each of these, and a change counts as breaking.

## Conditions

- Conditions from `search()`, `filter()`, `range()`, `where()`, `custom({ where })` and
  `initialArgs.where` are AND-ed. None of them replaces another.
- `filter()` and `where()` drop top-level `undefined` values. `null` is a value and is kept.
  `custom()` and `initialArgs` drop `undefined` at any depth.
- `range()` skips a bound that is `undefined` or `null`. Bounds are inclusive.
- `search()` adds nothing when the text is empty or only spaces. A text that is not a string throws.
- The keys `__proto__`, `constructor` and `prototype` throw. They are never dropped silently, because a
  dropped condition would return more rows.

## Precedence

- An explicit method beats the same option from `custom()` or `initialArgs`, in any call order.
- Of `sortBy()` and `orderBy()`, the last call counts.
- One projection is sent: `select()` clears `include()` and `omit()`, and the other way around.
  `include()` and `omit()` combine. `select` is never sent next to `include` or `omit`.
- Cursor pagination beats offset pagination when both are configured. The active mode owns `cursor`,
  `skip` and `take`, so raw values from `custom()` do not leak in.

## Sorting

- `sortBy()` sorts descending unless `sortOrder` is `'asc'`. Any other `sortOrder` throws.
- With `allowed`, a field outside the list throws a `QueryInputError`.

## Offset pagination

- `limit` is clamped to 1–1,000 and defaults to 10. A page below 1 becomes page 1. Numeric strings
  are read as numbers.
- A page beyond 100,000 skipped rows is empty, and `meta.page` still names the requested page.
- With `strictNumbers`, all of these throw a `QueryInputError` instead, and so do fractions.
- `executeWithMeta()` runs `count` and `findMany` in parallel. `{ includeTotal: false }` skips the count, and
  `total` and `totalPage` are `null`.
- `executeWithMeta()` throws after `cursorPaginate()`, and for a `distinct` query unless `includeTotal` is
  `false`.

## Cursor pagination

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

## Instances

- One builder describes one query. Do not share an instance between requests.
- `select()`, `include()`, `omit()`, and `custom()` with a `select` or `include`, return a new
  builder. Other methods change the builder and return it. `clone()` copies it.
- Execute methods do not change the builder.
- `first()` ignores pagination and returns the first row of the whole result.
- The global dialect is shared between the ESM and CommonJS copies of the package in one process.
