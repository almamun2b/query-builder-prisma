---
title: 'Prisma pagination in Next.js, NestJS, Express, Fastify and Hono'
description: 'Complete list endpoints with search, sorting, pagination and 400 responses for Next.js, NestJS, Express, Fastify and Hono, tested on the real frameworks.'
---

# Framework recipes

Every recipe serves `GET /users?q=ada&sort=email&page=1&limit=20` and answers bad input with a 400. The code
is [run against the real frameworks](https://github.com/almamun2b/query-builder-prisma/tree/main/examples/frameworks)
in CI.

They share two functions. The first is the endpoint itself:

<<< ../examples/validation.ts#list-endpoint

The second turns errors into responses:

<<< ../examples/validation.ts#to-response

`oneOf` is on the [validation page](./examples/validation.md#check-filter-values).

::: warning One builder per query
Create the builder inside the function, as above. A builder at the top of a module is shared by all requests and
mixes their conditions.
:::

## Next.js

### Route handler

<<< ../examples/frameworks/nextjs-route.ts

### Server Component

<<< ../examples/frameworks/nextjs-page.tsx

A builder cannot be passed to a Client Component. Pass the rows.

## NestJS

<<< ../examples/frameworks/nestjs.ts#service

Register the filter once, here on a controller or with `app.useGlobalFilters()`:

<<< ../examples/frameworks/nestjs.ts#filter

## Express

<<< ../examples/frameworks/express.ts

Express can parse `?role[not]=ADMIN` into an object. `oneOf` refuses it.

## Fastify

<<< ../examples/frameworks/fastify.ts

## Hono

<<< ../examples/frameworks/hono.ts

## Edge runtimes

The package uses no Node.js API, so it runs on Cloudflare Workers, Vercel Edge, Deno and Bun. Your Prisma client
has to support the runtime as well: use a
[driver adapter](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/database-drivers).

## Related

- [Validation and errors](./examples/validation.md)
- [Getting started](./getting-started.md)
