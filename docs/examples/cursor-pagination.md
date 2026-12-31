---
title: 'Prisma cursor pagination and infinite scroll examples'
description: 'Prisma infinite scroll, next and previous buttons, chat history, and cursors for Int, BigInt and DateTime columns, with working code.'
---

# Infinite scroll and feed examples

## Infinite scroll

<<< ../../examples/cursor-pagination.ts#infinite-scroll

Send `meta.nextCursor` to the client. It returns it as `?cursor=` for the next chunk, and `null` means
the end. A first request without a cursor starts at the top.

The sort and the cursor are separate: sort by whatever the feed needs and keep the unique `id` as the
cursor. New posts that arrive in the meantime do not shift the pages.

In React, with TanStack Query:

```tsx
const { data, fetchNextPage, hasNextPage } = useInfiniteQuery({
  queryKey: ['feed'],
  queryFn: ({ pageParam }) => fetch(`/api/feed?cursor=${pageParam}`).then((r) => r.json()),
  initialPageParam: '',
  getNextPageParam: (page) => page.meta.nextCursor, // null stops it
});
```

## Next and previous buttons

<<< ../../examples/cursor-pagination.ts#both-ways

Use `meta.nextCursor` as `?after=` and `meta.prevCursor` as `?before=`. Rows come back in the same order
in both directions.

## Int ids

<<< ../../examples/cursor-pagination.ts#int-id

`meta` holds cursors as strings, and Prisma refuses a string for an `Int` column. `cursorType` converts
it. A cursor that is not a number throws a `QueryInputError` before any query runs.

## BigInt ids

<<< ../../examples/cursor-pagination.ts#bigint-id

`JSON.stringify` cannot write a `bigint`. Convert the ids in your rows to strings before you respond. The
cursors in `meta` are strings already.

## Date cursors

<<< ../../examples/cursor-pagination.ts#date-cursor

Prisma accepts only unique columns as a cursor. `createdAt` rarely is one: two rows can share a
timestamp. Prefer `id` as the cursor and sort by the date.

## Chat history

<<< ../../examples/cursor-pagination.ts#chat

`direction: 'backward'` without a cursor starts from the end of the sort, which is the newest message
here.

## Related

- [Cursor pagination guide](../guides/cursor-pagination.md)
- [GraphQL connections](./graphql-relay.md)
- [Exports and batch jobs](./export-and-batch.md)
