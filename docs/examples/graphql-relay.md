---
title: 'Prisma GraphQL Relay connection example'
description: 'Implement a Relay cursor connection on Prisma: first, after, last and before, opaque cursors on every edge, and exact pageInfo flags.'
---

# GraphQL Relay connection

<<< ../../examples/graphql-relay.ts#relay

The resolver works with any GraphQL server, because it is a plain function.

- Every edge has its own cursor, since the cursor is the node's `id`. A client can continue from any edge.
- `strict: true` makes both `pageInfo` flags exact. It usually costs no extra query.
- Cursors are encoded so that clients treat them as opaque. That is not protection: a client can decode
  them.

The schema:

```graphql
type Query {
  posts(first: Int, after: String, last: Int, before: String): PostConnection!
}
type PostConnection {
  edges: [PostEdge!]!
  pageInfo: PageInfo!
}
type PostEdge {
  node: Post!
  cursor: String!
}
type PageInfo {
  hasNextPage: Boolean!
  hasPreviousPage: Boolean!
  startCursor: String
  endCursor: String
}
```

## Related

- [Cursor pagination guide](../guides/cursor-pagination.md)
