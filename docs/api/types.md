---
title: 'TypeScript types'
description: 'Types exported by query-builder-prisma: pagination metadata, inputs, dialects, and helpers that read where, select and row types from a Prisma model.'
---

# Types

You rarely need these: a builder infers everything from the model. They help when you write your own functions
around it. In the helpers, `D` is the type of a model, such as `typeof prisma.user`.

```ts
import type { PaginationMeta, WhereOf } from 'query-builder-prisma';

type UserWhere = WhereOf<typeof prisma.user>;
```

## Results

```ts
interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPage: number;
}

interface CursorMeta {
  limit: number;
  nextCursor: string | null;
  prevCursor: string | null;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
```

`PaginationMetaNoTotal` is `PaginationMeta` with `null` for `total` and `totalPage`: the result of
`executeWithMeta({ includeTotal: false })`.

## Inputs

| Type                     | Meaning                                                   |
| ------------------------ | --------------------------------------------------------- |
| `QueryBuilderOptions<D>` | the [constructor options](./query-builder.md#constructor) |
| `FilterInput<D>`         | the argument of `filter()`                                |
| `SearchFieldOf<D>`       | a field or dot path for `search()`                        |
| `RangeInput`             | `{ from?, to? }` with `RangeBound` values                 |
| `RangeBound`             | `string \| number \| bigint \| Date`                      |
| `SortOrder`              | `'asc' \| 'desc'`                                         |
| `PageNumberInput`        | `number \| string \| null \| undefined`                   |
| `CursorValue`            | `string \| number \| bigint \| Date`                      |
| `CursorType`             | `'string' \| 'number' \| 'bigint' \| 'date'`              |
| `CursorDirection`        | `'forward' \| 'backward'`                                 |

## Dialects

| Type                  | Meaning                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `Dialect`             | names of the built-in dialects                                                                                          |
| `DialectCapabilities` | `caseInsensitiveMode`: Prisma accepts `mode: 'insensitive'`. `caseInsensitiveCollation`: `contains` ignores case anyway |
| `ResolvedDialect`     | `{ name, capabilities }`, returned by `resolveDialect()`                                                                |

## Read types from a model

| Type                                                                     | Meaning                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `PrismaModelDelegate`                                                    | anything with `findMany` and `count`: the constraint for `D` |
| `FindManyArgsOf<D>`                                                      | all arguments of `findMany`                                  |
| `WhereOf<D>`, `OrderByOf<D>`, `SelectOf<D>`, `IncludeOf<D>`, `OmitOf<D>` | one of them                                                  |
| `WhereKeyOf<D>`, `OrderKeyOf<D>`                                         | the field names that `where` and `orderBy` accept            |
| `RowElementOf<D>`, `RowsOf<D>`                                           | one full row, and the array                                  |

## Projection results

| Type                                                          | Meaning                                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `FindResultOf<D, TArgs>`                                      | the rows for a model and a projection such as `{ select: { id: true } }` |
| `FindRowOf<D, TArgs>`                                         | one of these rows                                                        |
| `BuiltArgsOf<D, TArgs>`, `ProjectionArgs<TArgs>`              | the return type of `buildArgs()` and its projection part                 |
| `ApplySelect`, `ApplyInclude`, `ApplyOmit`, `ApplyProjection` | the steps of the engine, for a row type of your own                      |

```ts
import type { FindRowOf } from 'query-builder-prisma';

type UserListItem = FindRowOf<typeof prisma.user, { select: { id: true; email: true } }>;
// { id: number; email: string }
```

Or [derive it from the query](../examples/projections.md#name-the-row-type).
