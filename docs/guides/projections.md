---
title: 'Typed select, include and omit for Prisma'
description: 'Exact result types for Prisma select, include and omit, relations and counts included, without importing generated Prisma types.'
---

# Select, include and omit

The result type follows your projection, as it does with Prisma itself.

```ts
const users = await new QueryBuilder(prisma.user)
  .select({ id: true, profile: { select: { city: true } } })
  .execute();
// { id: number; profile: { city: string } | null }[]
```

| Method      | Result                              | Combines with |
| ----------- | ----------------------------------- | ------------- |
| `select()`  | only the named fields and relations | nothing       |
| `include()` | all fields, plus relations          | `omit()`      |
| `omit()`    | all fields except the named ones    | `include()`   |

`select()` clears the other two, and they clear `select()`, because Prisma rejects those combinations.

::: tip Use the returned builder
These methods return a **new** builder, because the type changes. `query.select({ id: true })` on a line of its
own does nothing.
:::

## Relations

```ts
.include({
  posts: { where: { status: 'PUBLISHED' }, orderBy: { publishedAt: 'desc' }, take: 3 },
  _count: { select: { posts: true } },
})
// User & { posts: Post[]; _count: { posts: number } }
```

Every nested option of Prisma works. Limit lists with `take`: an `include` without it loads all related rows of
every row on the page.

## omit

```ts
.omit({ passwordHash: true })
```

Available since Prisma 6.2. On earlier versions use `select()`.

For secrets, `select()` is the safer choice: a column that you add later stays out until you name it.

## How exact are the types?

They match Prisma's own inference on versions 5, 6 and 7, and a test compares the two. There are a few
cases where the type is wider than the data:

- A plain `boolean` instead of `true` makes the field optional.
- Default fields of a relation inside a list can be optional. Name them in a nested `select` for the exact type.
- `initialArgs`, `custom({ omit })`, and projections in a variable with a wide type (`Prisma.UserSelect`) are
  not tracked. Write literals, or add `satisfies`:

```ts
const userFields = { id: true, email: true } satisfies Prisma.UserSelect;
query.select(userFields); // exact
```

`buildArgs()` gives you Prisma's own inference for any query:

```ts
const rows = await prisma.user.findMany(query.buildArgs());
```

## Related

- [Typed result examples](../examples/projections.md)
- [API: select](../api/query-builder.md#select), [include](../api/query-builder.md#include),
  [omit](../api/query-builder.md#omit)
