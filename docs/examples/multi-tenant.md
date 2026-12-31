---
title: 'Prisma soft delete and multi-tenant examples'
description: 'Scope every Prisma query to a tenant and hide soft-deleted rows with a seed condition that later calls cannot remove.'
---

# Soft delete and tenant examples

## Soft delete

<<< ../../examples/multi-tenant.ts#soft-delete

`initialArgs.where` is AND-ed in front of every other condition. No method can replace it.

## Tenants

<<< ../../examples/multi-tenant.ts#tenant

Export only this factory from your data layer, and a query without the tenant cannot be written by
accident.

::: warning Relations are not scoped
The seed filters the model you query. Rows loaded with `include()` follow the foreign key and are not
filtered. Add a `where` inside the include, or use row-level security in the database, when a relation
can cross tenants.
:::

## Visibility by role

<<< ../../examples/multi-tenant.ts#row-level

## Related

- [Advanced patterns](../guides/advanced.md)
