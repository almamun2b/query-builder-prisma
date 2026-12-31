---
title: 'Prisma case-insensitive search on every database'
description: 'mode insensitive works on PostgreSQL, CockroachDB and MongoDB and throws on MySQL, MariaDB, SQLite and SQL Server. Configure it once for any database.'
---

# Databases (dialects)

Prisma's `mode: 'insensitive'` exists on some databases and throws on the others. Tell the builder which
one you use, and `search()` does the right thing.

```ts
import { configQueryBuilder } from 'query-builder-prisma';

configQueryBuilder({ dialect: 'postgresql' }); // for the whole process
new QueryBuilder(prisma.user, { dialect: 'mysql' }); // for one builder
```

| `dialect`                              | `search()` sends      | Upper and lower case                                 |
| -------------------------------------- | --------------------- | ---------------------------------------------------- |
| `postgresql`, `cockroachdb`, `mongodb` | `mode: 'insensitive'` | ignored                                              |
| `mysql`, `mariadb`, `sqlserver`        | plain `contains`      | ignored by the default collation                     |
| `sqlite`                               | plain `contains`      | ignored for A–Z. Other letters (`É`, `Ä`) must match |
| not configured (`universal`)           | plain `contains`      | **must match** on PostgreSQL, CockroachDB, MongoDB   |

::: warning No dialect, no error
Without a dialect the builder sends only what every database accepts. On PostgreSQL a search for `ada` then
silently misses `Ada`. If your search finds too little, check this first.
:::

## Where the dialect comes from

The first match counts:

1. the `dialect` option of the builder
2. `configQueryBuilder({ dialect })`
3. a function you register with `setDialectDetector()`
4. `'universal'`

An unknown name, such as `'postgres'`, falls back to `'universal'`. Check with
[`resolveDialect()`](../api/functions.md#resolvedialect).

## Two databases in one process

Set the common one globally and pass `dialect` to the builders for the other. Or write a small factory for
each client:

```ts
export const analytics = <D extends PrismaModelDelegate>(delegate: D) =>
  new QueryBuilder(delegate, { dialect: 'mysql' });
```

## Another database

```ts
import { registerDialect } from 'query-builder-prisma';

registerDialect('my-database', {
  caseInsensitiveMode: true, // does Prisma accept mode: 'insensitive' there?
  caseInsensitiveCollation: false,
});
```

## Related

- [Filtering and search](./filtering.md)
- [Dialect functions](../api/functions.md)
