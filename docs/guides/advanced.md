---
title: 'Advanced query-builder-prisma patterns'
description: 'Raw findMany options with custom, permanent conditions with initialArgs, clone for shared queries, strict numbers, client extensions and security notes.'
---

# Advanced patterns

## custom: any other findMany option

```ts
.custom({ distinct: ['tenantId'] })
```

- A `where` is AND-ed with the others.
- Methods such as `sortBy()` and `select()` beat the same option in `custom()`, in any order.
- `undefined` never overwrites an earlier value.

## initialArgs: permanent conditions

```ts
export const activeUsers = () =>
  new QueryBuilder(prisma.user, { initialArgs: { where: { deletedAt: null } } });
```

`where` cannot be removed by a later call. Other options in `initialArgs` are defaults that methods override.

## clone: branch a query

```ts
const base = new QueryBuilder(prisma.user).filter({ tenantId });
const [total, admins] = await Promise.all([
  base.count(),
  base.clone().filter({ role: 'ADMIN' }).count(),
]);
```

`select()`, `include()` and `omit()` copy by themselves.

## A reusable factory

Collect your defaults in one function instead of repeating them:

```ts
import { QueryBuilder, type PrismaModelDelegate } from 'query-builder-prisma';

export const query = <D extends PrismaModelDelegate>(delegate: D) =>
  new QueryBuilder(delegate, { dialect: 'postgresql', strictNumbers: true });

query(prisma.user).filter({ role: 'ADMIN' }); // fully typed
```

Prefer this to a subclass: `select()` returns a plain `QueryBuilder`, without the methods of your class.

## Transactions and client extensions

The builder works with every delegate that has `findMany` and `count`:

```ts
await prisma.$transaction(async (tx) => {
  const rows = await new QueryBuilder(tx.order).filter({ status: 'OPEN' }).execute();
  // …
});

const extended = prisma.$extends(/* … */);
new QueryBuilder(extended.user).execute(); // computed fields are typed
```

A read replica works the same way: pass `replica.user`.

## Debugging

```ts
console.dir(query.buildArgs(), { depth: null });
```

## Security

- **Filter values**: validate them. `filter()` accepts operators, so an object from a query string changes
  the meaning of the filter. See [Validation](../examples/validation.md).
- **Sort fields**: pass `allowed`.
- **Other field names** in `range()`, `search()` and `cursorField`: take them from your code only.
- **Keys** named `__proto__`, `constructor` or `prototype` are refused with an error.
- **Page sizes** are limited to 1,000 rows and 100,000 skipped rows.
- **SQL injection** is not possible through the builder. It passes values to Prisma, which sends them as
  parameters.
- **Cursors** are ordinary ids, not secrets. Permissions belong in the conditions of the query.

## Related

- [Behavior contracts](../behavior-contracts.md)
- [Known limitations](../known-limitations.md)
