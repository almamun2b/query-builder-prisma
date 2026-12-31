---
title: 'Known limitations'
description: 'What query-builder-prisma does not do, what happens in each case and what to do instead: Prisma 8, deleted cursors, distinct totals and typing gaps.'
---

# Known limitations

Read this before you adopt the package. Each entry says what happens and what to do instead.

## Compatibility

- **Prisma 8 is not supported.** Its query API has no `findMany` and no `count`. Stay on Prisma 7 to use this
  package. See [Prisma versions](./guides/prisma-versions.md).
- **`omit()` needs Prisma 6.2 or later.** Earlier versions reject the argument, or need a preview flag.

## Input

- **`filter()` does not check values.** It accepts Prisma operators by design, and a query string can hold
  one. Validate request values first. See
  [Validation](./examples/validation.md).
- **Only `sortBy()` has an allow-list.** Field names for `range()`, `search()` and `cursorField` must come
  from your code, not from a request.
- **`search()` treats `%` and `_` as wildcards** on SQL databases, because Prisma does not escape them.
- **A field named `constructor` or `prototype` cannot be queried.** The names are refused.

## Pagination

- **A deleted cursor row gives an empty page.** Prisma cannot find the position. Start again from the
  first page. A row that only stopped matching the filter is not a problem.
- **The cursor must be one unique column.** Compound unique keys (`@@id([a, b])`) are not supported.
- **Offset pages can repeat rows when sort values are equal.** The tie-breaker is added for cursors
  only. End the sort with a unique field: `orderBy([{ createdAt: 'desc' }, { id: 'desc' }])`.
- **`total` and the rows come from two queries**, not one transaction. A row inserted in between can make
  them differ by one.
- **No total for `distinct` queries.** Prisma's `count` ignores `distinct`, so `executeWithMeta()` throws. Pass
  `{ includeTotal: false }`.

## Relations

- **Dot paths reach to-one relations only.** For a list relation, use
  `where({ posts: { some: { … } } })`.
- **`initialArgs.where` does not filter included relations.** Add a `where` inside the `include`.

## Types

- **Some projections are not reflected in the result type**: `select` or `include` in `initialArgs`,
  `custom({ omit })`, and any projection held in a variable with a wide type. The query is right, but the type
  can claim fields that were not returned. Use `select()`, `include()` and `omit()` with literals.
- **Default fields of a relation inside a list can be typed optional**, because the client-wide `omit`
  setting is not visible there. An explicit nested `select` is exact.
- **Without a generated client** (a hand-written delegate), relations missing from its row type are
  `unknown` and `_count: true` is `Record<string, number>`.
- **A subclass loses its own methods after `select()`, `include()`, `omit()` and `clone()`.** They return a
  plain `QueryBuilder`. Prefer a factory function to a subclass.

## Something missing?

Report it in an [issue](https://github.com/almamun2b/query-builder-prisma/issues). A fake model with `findMany`
and `count` is enough to reproduce most problems.
