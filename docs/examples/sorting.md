---
title: 'Prisma orderBy examples: dynamic and relation sorting'
description: 'Sort Prisma queries by a request parameter with an allow-list, by several fields, by a relation count, and with a JSON:API style sort parameter.'
---

# Sorting examples

## Sort by a request parameter

<<< ../../examples/sorting.ts#allow-list

Without `allowed`, a client could order by any column, `passwordHash` included, and learn about its
values from the order. A refused field throws a `QueryInputError`: [answer it with a 400](./validation.md).

## Several fields

<<< ../../examples/sorting.ts#multi-key

End a sort with a unique field when you paginate. Otherwise rows with equal values may change places
between two pages.

## Sort by a relation count

<<< ../../examples/sorting.ts#relation-count

## A combined sort parameter

<<< ../../examples/sorting.ts#sort-param

## Related

- [Sorting guide](../guides/sorting.md)
- [Indexes for a sort](../guides/performance.md)
