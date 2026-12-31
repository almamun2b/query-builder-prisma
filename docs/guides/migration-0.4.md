---
title: 'Upgrade query-builder-prisma to 0.4'
description: 'What changed in query-builder-prisma 0.4: corrected cursor pagination, new errors for wrong input, and the steps to upgrade from 0.3.'
---

# Upgrade to 0.4

0.4 corrects cursor pages that could lose rows, and it refuses some calls that used to return wrong data.
Most apps need no code change.

```bash
npm install query-builder-prisma@^0.4.0
```

A range such as `^0.3.2` does not install 0.4 by itself.

## Check these calls

| If you…                                           | Then…                                                                                         |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| call `execute()` after `cursorPaginate()`         | call `executeWithCursor()`. `execute()` throws now; it used to return one row too many        |
| call `executeWithMeta()` on a `distinct` query    | pass `{ includeTotal: false }`. The total was wrong, so it throws now                         |
| use `strictNumbers` and pass fractions            | pass whole numbers. `2.5` throws now                                                          |
| pass a `sortOrder` other than `'asc'` or `'desc'` | fix the value. It throws a `QueryInputError` before the query instead of a Prisma error after |
| pass `null` as a `range()` bound                  | nothing: it is skipped now. It used to send `gte: null`                                       |
| compare the arguments of cursor queries in tests  | update them, see below                                                                        |
| annotate relations as `unknown` or cast them      | remove the cast. Relation types are exact now                                                 |

## Cursor arguments have changed

The page you get is the same or more correct, but the query differs:

```ts
.sortBy({ sortBy: 'createdAt' }).cursorPaginate({ cursor: 'c1', limit: 20 }).buildArgs();

// 0.3: { orderBy: { createdAt: 'desc' }, cursor: { id: 'c1' }, skip: 1, take: 21 }
// 0.4: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], cursor: { id: 'c1' }, take: 22 }
```

- The unique cursor field ends the sort, so rows with equal values are not lost.
- The cursor row is fetched and removed instead of skipped, so a row that left the filter does not cost you
  the next one.

If you run `prisma.x.findMany(query.buildArgs())` with cursors yourself, switch to `executeWithCursor()`.

An index on the sort column alone still works. One that ends with the cursor field is better:
`@@index([createdAt, id])`.

## Is `cursorField` a date?

Earlier documentation showed `cursorField: 'createdAt'`. Prisma accepts that only for a `@unique` column.
Remove the option and keep the sort:

```ts
.sortBy({ sortBy: 'createdAt' })
.cursorPaginate({ cursor, limit: 20 }) // id is the cursor
```

## New

- `sortBy({ allowed })` refuses fields that are not on your list.
- `QueryInputError`, with the name of the option in `param`, for [400 responses](../examples/validation.md).
- `omit()`, with a typed result.
- `search()` reaches to-one relations: `'profile.bio'`.
- `paginate()` accepts numeric strings, and optional parameters accept `null`.

Every change is in the [changelog](https://github.com/almamun2b/query-builder-prisma/blob/main/CHANGELOG.md).
