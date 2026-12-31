---
title: 'Prisma 5, 6, 7 and 8 compatibility'
description: 'query-builder-prisma supports Prisma Client 5, 6 and 7. Prisma 8 replaced findMany with a new query API, so it is not supported. What to do now.'
---

# Prisma versions

| Prisma | Supported | Tested in CI on    | Notes                                        |
| ------ | --------- | ------------------ | -------------------------------------------- |
| 5      | yes       | SQLite, PostgreSQL | no `omit()`                                  |
| 6      | yes       | SQLite, PostgreSQL | `omit()` from 6.2                            |
| 7      | yes       | SQLite, PostgreSQL | recommended                                  |
| 8      | **no**    | –                  | new query API without `findMany` and `count` |

The builder needs two methods on your model, `findMany` and `count`, with the arguments Prisma has used
since version 2. It imports nothing from Prisma, so moving between 5, 6 and 7 needs no change here.

## Prisma 8

Prisma 8 has a chain of its own (`where().orderBy().limit().all()`) instead of an arguments object. There
is no `findMany` to call, so `new QueryBuilder()` cannot work, and TypeScript reports it.

- **On Prisma 7?** Stay there while you use this package. Prisma supports version 7 until June 2028.
- **Starting with Prisma 8?** Use its own query API.

An adapter for Prisma 8 is under consideration. If you need it, say so in an
[issue](https://github.com/almamun2b/query-builder-prisma/issues): that decides whether it gets built.

::: info Earlier versions of these docs were wrong
Up to 0.3.2 the documentation claimed support for Prisma 8 and all later versions. That was never tested and
is not true.
:::

## How it is tested

The [compatibility suite](https://github.com/almamun2b/query-builder-prisma/tree/main/compat) installs each Prisma
version, generates a client and runs the built package against a database. It also compares the result types
with Prisma's own. The other databases are not part of it.
