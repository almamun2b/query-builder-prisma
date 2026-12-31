---
title: 'Validate Prisma filters from request parameters'
description: 'Turn untrusted query strings into safe Prisma queries: allow-lists, operator injection, strict numbers, and one handler for 400 and 404 responses.'
---

# Validation and error examples

## What the builder checks

| Input                         | What happens                                                   |
| ----------------------------- | -------------------------------------------------------------- |
| `?q=a&q=b` (an array)         | `search()` throws `QueryInputError`                            |
| `?sort=passwordHash`          | `sortBy({ allowed })` throws `QueryInputError`                 |
| `?order=sideways`             | `sortBy()` throws `QueryInputError`                            |
| `?cursor=abc` for an `Int` id | `cursorPaginate()` throws `QueryInputError`                    |
| `?limit=1000000`              | clamped to 1,000, or `QueryInputError` with `strictNumbers`    |
| `__proto__` as a key          | throws `QueryInputError`                                       |
| `?role[not]=ADMIN`            | **not checked**: `filter()` accepts Prisma operators by design |

All of them throw before a query is sent.

## Check filter values

`filter()` takes operators such as `{ in: [...] }`, so an object from the query string is a valid filter.
Accept only known values:

<<< ../../examples/validation.ts#one-of

A schema library does the same job. With Zod, `z.enum(['ADMIN', 'EDITOR', 'MEMBER']).optional()` refuses
the object.

## A complete list endpoint

<<< ../../examples/validation.ts#list-endpoint

## Errors to HTTP responses

<<< ../../examples/validation.ts#to-response

`error.param` names the option that was refused (`'sortBy'`, `'cursor'`, `'limit'`…), so a client can
show the message next to the right field. The [framework recipes](../framework-recipes.md) use this
function.

## Related

- [Security notes](../guides/advanced.md#security)
- [Error classes](../api/functions.md#errors)
