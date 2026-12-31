# query-builder-prisma

[![npm version](https://img.shields.io/npm/v/query-builder-prisma.svg)](https://www.npmjs.com/package/query-builder-prisma)
[![CI](https://github.com/almamun2b/query-builder-prisma/actions/workflows/ci.yml/badge.svg)](https://github.com/almamun2b/query-builder-prisma/actions/workflows/ci.yml)
[![npm downloads](https://img.shields.io/npm/dm/query-builder-prisma.svg)](https://www.npmjs.com/package/query-builder-prisma)
[![license](https://img.shields.io/npm/l/query-builder-prisma.svg)](https://github.com/almamun2b/query-builder-prisma/blob/main/LICENSE)

**A type-safe, fluent query builder for Prisma list endpoints.** Turn request parameters into one typed
`findMany` call: search, filters, sorting, offset and cursor pagination, `select`, `include` and `omit`.

[**npm**](https://www.npmjs.com/package/query-builder-prisma) ·
[**Documentation**](https://almamun2b.github.io/query-builder-prisma/) ·
[**Live demo**](https://almamun2b.github.io/query-builder-prisma/demo) ·
[**Examples**](https://almamun2b.github.io/query-builder-prisma/examples/) ·
[**API**](https://almamun2b.github.io/query-builder-prisma/api/query-builder)

```bash
npm install query-builder-prisma
```

```ts
import { QueryBuilder } from 'query-builder-prisma';

// GET /users?q=ada&role=ADMIN&sort=createdAt&page=2
const { meta, data } = await new QueryBuilder(prisma.user, { dialect: 'postgresql' })
  .search({ searchText: q, fields: ['name', 'email'] }) // case-insensitive, any field
  .filter({ role }) // undefined adds no condition
  .range({ createdAt: { from, to } })
  .sortBy({ sortBy: sort, allowed: ['createdAt', 'name'] }) // anything else: QueryInputError
  .paginate({ page, limit: 20 })
  .select({ id: true, email: true })
  .executeWithMeta();

// meta: { page: 2, limit: 20, total: 142, totalPage: 8 }
// data: { id: number; email: string }[]
```

## Why use it

- **Cursor pages without lost rows**, on any sort column. The builder adds the tie-breaker.
- **Search that works on your database.** `mode: 'insensitive'` is sent only where Prisma accepts it.
- **Safe input handling.** Allow-lists for sort fields, limits on page sizes, one error class for a 400.
- **Exact result types**, relations included.
- **No dependencies and no Prisma import.** 4.7 kB minified and compressed.

## Compatibility

| Area      | Supported                                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------- |
| Prisma    | Client **5, 6 and 7**. [Prisma 8](https://almamun2b.github.io/query-builder-prisma/guides/prisma-versions) is not supported |
| Databases | PostgreSQL, MySQL, MariaDB, SQLite, SQL Server, CockroachDB, MongoDB                                                        |
| Runtimes  | Node.js 18 and later, Bun, Deno, Cloudflare Workers, Vercel                                                                 |
| Modules   | ESM and CommonJS with type declarations                                                                                     |

## Two things to get right

- **Set the `dialect`.** Without it, `search()` is case-sensitive on PostgreSQL, CockroachDB and MongoDB.
  [Databases](https://almamun2b.github.io/query-builder-prisma/guides/dialects)
- **Validate request values before `filter()`.** It accepts Prisma operators, and Express parses
  `?role[not]=ADMIN` into one. [Validation](https://almamun2b.github.io/query-builder-prisma/examples/validation)

## Documentation

- [Getting started](https://almamun2b.github.io/query-builder-prisma/getting-started) and [framework recipes](https://almamun2b.github.io/query-builder-prisma/framework-recipes)
- [Behavior contracts](https://almamun2b.github.io/query-builder-prisma/behavior-contracts): the exact rules you can rely on
- [Known limitations](https://almamun2b.github.io/query-builder-prisma/known-limitations): read these before you adopt the package
- [Migrating to 0.4](https://almamun2b.github.io/query-builder-prisma/guides/migration-0.4) and the [changelog](https://github.com/almamun2b/query-builder-prisma/blob/main/CHANGELOG.md)

## Contributing

See [CONTRIBUTING.md](https://github.com/almamun2b/query-builder-prisma/blob/main/CONTRIBUTING.md). Report
security issues as [SECURITY.md](https://github.com/almamun2b/query-builder-prisma/blob/main/SECURITY.md) describes.

MIT licensed. Not affiliated with Prisma.
