---
title: 'Prisma search and filter examples'
description: 'Build Prisma where conditions from optional query parameters: case-insensitive search, relations, date ranges, lists of values, OR and NOT.'
---

# Search and filter examples

Conditions from `search()`, `filter()`, `range()` and `where()` are combined with AND. A value that is
`undefined` adds no condition, so optional parameters need no `if`.

::: warning Validate values that come from a request
Express, for one, parses `?role[not]=ADMIN` into the object `{ not: 'ADMIN' }`, which is a valid Prisma
filter. Check request values before they reach `filter()`: see [Validation](./validation.md).
:::

## Optional parameters

<<< ../../examples/search-and-filter.ts#optional-params

`search()` matches when any field contains the text. Set the [dialect](../guides/dialects.md): it decides
how case-insensitive matching is requested.

## Search relations

<<< ../../examples/search-and-filter.ts#relation-search

Dot paths reach to-one relations. For a list relation, see
[below](#filter-by-a-list-relation).

## Every word must match

`search()` looks for the whole text. For "ada london" to find Ada from London, search each word:

<<< ../../examples/search-and-filter.ts#every-word

On large tables a `contains` search cannot use a normal index. See
[Performance](../guides/performance.md#text-search).

## Date ranges

<<< ../../examples/search-and-filter.ts#date-range

`from` and `to` are inclusive (`gte` and `lte`). Build the end of the day yourself, as above, or the last
day is cut off at midnight.

## Number ranges on a relation

<<< ../../examples/search-and-filter.ts#number-range

## Operators

<<< ../../examples/search-and-filter.ts#operators

`null` is a value here: `deletedAt: null` matches rows without a deletion date. Only `undefined` is
dropped.

## Several values in one parameter

<<< ../../examples/search-and-filter.ts#multi-value

## Filter by a list relation

<<< ../../examples/search-and-filter.ts#to-many

## OR and NOT

<<< ../../examples/search-and-filter.ts#or-not

## Related

- [Filtering and search guide](../guides/filtering.md)
- [Validation and errors](./validation.md)
