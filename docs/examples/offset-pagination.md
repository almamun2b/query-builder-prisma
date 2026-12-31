---
title: 'Prisma pagination examples with total count'
description: 'Prisma offset pagination in practice: an admin table with page numbers and totals, pages without COUNT, and dashboard figures from one filter.'
---

# Table and total examples

## Admin table

<<< ../../examples/offset-pagination.ts#admin-table

```json
{
  "meta": { "page": 2, "limit": 20, "total": 48, "totalPage": 3 },
  "data": [{ "id": 28, "email": "ada.hamilton28@example.com", "role": "ADMIN", "createdAt": "…" }]
}
```

`COUNT` and `findMany` run at the same time. Numbers outside the allowed range are clamped: a page size
is at most 1,000. Use [`strictNumbers`](./validation.md) to refuse them instead.

## Without a COUNT query

Counting a large filtered table can take longer than reading the page. When the interface does not show
a total, skip it:

<<< ../../examples/offset-pagination.ts#skip-count

To know whether a next page exists, read one row more than you show:

<<< ../../examples/offset-pagination.ts#without-total

[Cursor pagination](./cursor-pagination.md) does that for you, and stays fast on deep pages.

## Dashboard figures

<<< ../../examples/offset-pagination.ts#dashboard

A builder collects conditions, so branch with `clone()`. Without it, the second `filter()` would also
apply to the third figure.

## Related

- [Offset pagination guide](../guides/pagination.md)
- [Performance](../guides/performance.md)
