---
title: 'Getting started with query-builder-prisma'
description: 'Install query-builder-prisma, set your database and build a typed Prisma query with search, filters, sorting and pagination in five minutes.'
---

# Getting started

## Install

::: code-group

```bash [npm]
npm install query-builder-prisma
```

```bash [pnpm]
pnpm add query-builder-prisma
```

```bash [yarn]
yarn add query-builder-prisma
```

```bash [bun]
bun add query-builder-prisma
```

:::

The package is [query-builder-prisma on npm](https://www.npmjs.com/package/query-builder-prisma).

You need Prisma Client 5, 6 or 7 and Node.js 18 or later (or Bun, Deno, or an edge runtime).
[Prisma 8](./guides/prisma-versions.md) has a different query API and is not supported.

## Set your database once

Do this where you create the client:

```ts
// src/db.ts
import { PrismaClient } from './generated/prisma/client';
import { configQueryBuilder } from 'query-builder-prisma';

configQueryBuilder({ dialect: 'postgresql' }); // your database

export const prisma = new PrismaClient(/* … */);
```

The dialect tells `search()` whether Prisma accepts `mode: 'insensitive'`. If you leave it out, searches on
PostgreSQL, CockroachDB and MongoDB are case-sensitive. [All dialects](./guides/dialects.md)

## Your first query

```ts
import { QueryBuilder } from 'query-builder-prisma';
import { prisma } from './db';

const { meta, data } = await new QueryBuilder(prisma.user)
  .search({ searchText: 'ada', fields: ['email', 'name'] })
  .filter({ role: 'ADMIN' })
  .range({ createdAt: { from: new Date('2026-01-01') } })
  .sortBy({ sortBy: 'createdAt', sortOrder: 'desc' })
  .paginate({ page: 1, limit: 20 })
  .select({ id: true, email: true })
  .executeWithMeta();

// meta: { page: 1, limit: 20, total: 142, totalPage: 8 }
// data: { id: number; email: string }[]
```

Nothing is sent until you call a method that executes:

| Method                                                                                             | Returns                                   |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| [`execute()`](./api/query-builder.md#execute)                                                      | the rows                                  |
| [`executeWithMeta()`](./api/query-builder.md#executewithmeta)                                      | rows with page, limit and total           |
| [`executeWithCursor()`](./api/query-builder.md#executewithcursor)                                  | rows with the next and previous cursor    |
| [`first()`](./api/query-builder.md#first), [`firstOrThrow()`](./api/query-builder.md#firstorthrow) | one row                                   |
| [`count()`](./api/query-builder.md#count)                                                          | the number of matching rows               |
| [`buildArgs()`](./api/query-builder.md#buildargs)                                                  | the `findMany` arguments, without a query |

## Use request parameters

Optional parameters need no `if`: an `undefined` value adds no condition.

```ts
const { meta, data } = await new QueryBuilder(prisma.user)
  .search({ searchText: query.q, fields: ['email', 'name'] })
  .filter({ role: oneOf('role', ROLES, query.role) })
  .sortBy({ sortBy: query.sort, allowed: ['createdAt', 'email'] })
  .paginate({ page: query.page, limit: query.limit })
  .executeWithMeta();
```

Two rules keep this safe:

1. **Validate what goes into `filter()`.** It accepts Prisma operators, and `?role[not]=ADMIN` can become
   one. `oneOf` is a [ten-line helper](./examples/validation.md#check-filter-values).
2. **Pass `allowed` to `sortBy()`.** Otherwise a client can sort by any column.

## One builder per query

A builder collects conditions. Create it where you run the query, never at the top of a module:

```ts
// Wrong: every request adds its conditions to the same object
const users = new QueryBuilder(prisma.user);

// Right: a function returns a new one each time
const users = () => new QueryBuilder(prisma.user);
```

`select()`, `include()` and `omit()` change the result type, so they return a new builder. Use the value
they return.

## Next steps

- Try it without installing: [live demo](./demo.md)
- Find your situation: [examples](./examples/index.md)
- Wire it into [Next.js, NestJS, Express, Fastify or Hono](./framework-recipes.md)
- Choose between [page numbers](./guides/pagination.md) and [cursors](./guides/cursor-pagination.md)
