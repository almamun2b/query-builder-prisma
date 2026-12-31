---
title: 'Type-safe Prisma query builder'
layout: page
sidebar: false
---

<main class="vp-doc home">

<div class="home-hero">
<div>

# The query builder for Prisma list endpoints

<p class="home-lead">Search, filters, sorting, pagination: turn the parameters of a request into one typed <code>findMany</code> call. No dependencies, nothing imported from Prisma, and results typed like Prisma's own.</p>

<div class="home-actions">

[Get started](/getting-started) [Try the live demo](/demo) [Browse examples](/examples/)

</div>

```bash
npm install query-builder-prisma
```

<p class="home-links"><a href="https://www.npmjs.com/package/query-builder-prisma">View on npm</a> · <a href="https://github.com/almamun2b/query-builder-prisma">Source on GitHub</a></p>

</div>

<HomeTrace />

</div>

<div class="home-section">

## One endpoint, with and without

Both versions answer `GET /users?q=&role=&sort=&page=&limit=` with rows and a total.

<div class="home-columns">
<div>

**With the builder**

```ts
const { meta, data } = await new QueryBuilder(prisma.user, {
  dialect: 'postgresql',
})
  .search({ searchText: q, fields: ['name', 'email'] })
  .filter({ role })
  .sortBy({ sortBy: sort, allowed: ['createdAt', 'name'] })
  .paginate({ page, limit })
  .select({ id: true, email: true })
  .executeWithMeta();
```

</div>
<div>

**By hand**

```ts
const size = Math.min(Math.max(Number(limit) || 10, 1), 1000);
const current = Math.max(Number(page) || 1, 1);
if (sort && !['createdAt', 'name'].includes(sort)) throw badRequest();
const text = { contains: q, mode: 'insensitive' } as const;
const where = {
  ...(q && { OR: [{ name: text }, { email: text }] }),
  ...(role && { role }),
};
const [total, data] = await Promise.all([
  prisma.user.count({ where }),
  prisma.user.findMany({
    where,
    orderBy: sort ? { [sort]: 'desc' } : undefined,
    skip: (current - 1) * size,
    take: size,
    select: { id: true, email: true },
  }),
]);
const meta = {
  page: current,
  limit: size,
  total,
  totalPage: Math.ceil(total / size),
};
```

</div>
</div>
</div>

<div class="home-section home-list home-pairs">

## Problems it prevents

Each of these was reproduced on real Prisma clients, and each has a test.

- **Rows lost between cursor pages**
  Sorting by a column with equal values, walking 1,003 rows on PostgreSQL returned only 647 different ones. The builder adds the tie-breaker. [How cursors work](/guides/cursor-pagination)
- **A page that loads the whole table**
  The same sort makes Prisma drop the `LIMIT` and read every remaining row into memory. With the tie-breaker the query stays small. [Measurements](/guides/performance)
- **A batch job that skips work**
  `cursor` with `skip: 1` loses one row whenever the last row stopped matching the filter. The builder does not skip blindly. [Batch jobs](/examples/export-and-batch)
- **A search that breaks on another database**
  `mode: 'insensitive'` throws on MySQL, MariaDB, SQLite and SQL Server. It is sent only where Prisma accepts it. [Databases](/guides/dialects)

</div>

<div class="home-section home-list">

## Find your situation

Every example is type-checked and run by the test suite before it reaches this site.

- [Admin table with search and totals](/examples/offset-pagination)
  Numbered pages, page size, a total, dashboards, and pages without a `COUNT`.
- [Infinite scroll, feeds and chat](/examples/cursor-pagination)
  Forward and backward cursors for string, `Int`, `BigInt` and date ids.
- [Search and filters from the URL](/examples/search-and-filter)
  Optional parameters, date ranges, relations, lists of values.
- [Validation and 400 responses](/examples/validation)
  Allow-lists, hostile query strings, one error handler.
- [Next.js, NestJS, Express, Fastify, Hono](/framework-recipes)
  Complete handlers, tested on the real frameworks.
- [Soft delete and multi-tenancy](/examples/multi-tenant)
  Conditions that no later call can remove.
- [GraphQL connections](/examples/graphql-relay)
  `first`, `after`, `last` and `before` as Relay defines them.
- [Exports and batch jobs](/examples/export-and-batch)
  Walk a large table in constant memory and resume after a crash.
- [Typed results and DTOs](/examples/projections)
  `select`, `include` and `omit` with exact relation types.

</div>

<div class="home-section">

## What it works with

| Area      | Supported                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Prisma    | Client 5, 6 and 7, each tested on SQLite and PostgreSQL. [Prisma 8](/guides/prisma-versions) replaced `findMany` and is not supported. |
| Databases | PostgreSQL, MySQL, MariaDB, SQLite, SQL Server, CockroachDB, MongoDB                                                                   |
| Runtimes  | Node.js 18 and later, Bun, Deno, Cloudflare Workers, Vercel                                                                            |
| Modules   | ESM and CommonJS, with type declarations for both                                                                                      |

The package reads two methods of your model, `findMany` and `count`, and derives every type from
them. Before you adopt it, read the [known limitations](/known-limitations).

</div>

</main>
