---
title: 'Offset pagination in Prisma with total count'
description: 'Page numbers with skip and take in Prisma: total and page count in one call, limits against huge pages, and when to skip COUNT or use cursors instead.'
---

# Offset pagination

Page numbers with a total. The right choice for admin tables and for anything where people jump to a page.

```ts
const { meta, data } = await new QueryBuilder(prisma.user)
  .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
  .paginate({ page: 2, limit: 20 })
  .executeWithMeta();

// meta: { page: 2, limit: 20, total: 142, totalPage: 8 }
```

## Offset or cursor?

|                                  | Offset                        | [Cursor](./cursor-pagination.md)              |
| -------------------------------- | ----------------------------- | --------------------------------------------- |
| Jump to page 7                   | yes                           | no                                            |
| Total number of pages            | yes                           | no                                            |
| Speed on deep pages              | slower with every page        | constant                                      |
| New rows while someone is paging | rows shift, some appear twice | stable                                        |
| Good for                         | admin tables, search results  | feeds, infinite scroll, exports, large tables |

## Limits

| Input                          | Default behavior                                | With `strictNumbers: true` |
| ------------------------------ | ----------------------------------------------- | -------------------------- |
| `limit` above 1,000 or below 1 | clamped to 1–1,000                              | throws `QueryInputError`   |
| `page` below 1                 | page 1                                          | throws                     |
| `'2'` (numeric string)         | read as 2                                       | read as 2                  |
| `2.7`                          | rounded down                                    | throws                     |
| `'abc'`                        | the default (page 1, limit 10)                  | throws                     |
| more than 100,000 skipped rows | an empty page; `meta.page` stays what was asked | throws before any query    |

Your interface may have a smaller maximum. Apply it first: `limit: Math.min(Number(query.limit) || 20, 100)`.
The bounds are exported as `DEFAULT_PAGE_SIZE`, `MAX_PAGE_SIZE` and `MAX_SKIP`.

## Without the total

`COUNT` has to visit every matching row. If you do not show the total, skip it:

```ts
const { meta, data } = await query.executeWithMeta({ includeTotal: false });
// meta: { page: 2, limit: 20, total: null, totalPage: null }
```

## Good to know

- Without `paginate()`, `executeWithMeta()` returns page 1 with 10 rows.
- `count` and `findMany` run in parallel, not in one transaction. A row that is inserted in between can make the
  total differ by one.
- `distinct` has no correct total in Prisma, so `executeWithMeta()` throws unless you pass
  `includeTotal: false`.

## Related

- [Table and total examples](../examples/offset-pagination.md)
- [API: paginate](../api/query-builder.md#paginate), [executeWithMeta](../api/query-builder.md#executewithmeta)
