---
title: 'Prisma query examples for every situation'
description: 'Copy-ready Prisma examples: admin tables, infinite scroll, search, validation, multi-tenancy, GraphQL Relay, exports, and handlers for Next.js, NestJS and Express.'
---

# Examples

Pick the situation you are in. All code on these pages is type-checked and executed by the test suite,
and you can change parameters yourself in the [live demo](../demo.md).

## Lists and pagination

| You are building                               | Example                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------- |
| An admin table with numbered pages and a total | [Admin table](./offset-pagination.md#admin-table)                   |
| Previous/next buttons on a large table         | [Without COUNT](./offset-pagination.md#without-a-count-query)       |
| A dashboard with several figures               | [Dashboard](./offset-pagination.md#dashboard-figures)               |
| Infinite scroll or a feed                      | [Infinite scroll](./cursor-pagination.md#infinite-scroll)           |
| Next and previous buttons on live data         | [Both directions](./cursor-pagination.md#next-and-previous-buttons) |
| Chat history that loads upwards                | [Chat history](./cursor-pagination.md#chat-history)                 |
| Cursors on `Int`, `BigInt` or date columns     | [Numeric cursors](./cursor-pagination.md#int-ids)                   |
| A GraphQL connection                           | [Relay](./graphql-relay.md)                                         |

## Search, filters and sorting

| You need                                       | Example                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| Optional filters from the query string         | [Optional parameters](./search-and-filter.md#optional-parameters)         |
| A search box over several fields and relations | [Search relations](./search-and-filter.md#search-relations)               |
| Date and number ranges                         | [Ranges](./search-and-filter.md#date-ranges)                              |
| `?role=ADMIN,EDITOR`                           | [Lists of values](./search-and-filter.md#several-values-in-one-parameter) |
| "Users who have a popular post"                | [List relations](./search-and-filter.md#filter-by-a-list-relation)        |
| Sorting that the client may choose             | [Allow-list](./sorting.md#sort-by-a-request-parameter)                    |
| Sorting by a relation or a count               | [Sort by a count](./sorting.md#sort-by-a-relation-count)                  |

## In your application

| You need                                    | Example                                             |
| ------------------------------------------- | --------------------------------------------------- |
| A complete handler for your framework       | [Framework recipes](../framework-recipes.md)        |
| 400 for bad input, 404 for a missing row    | [Validation and errors](./validation.md)            |
| Soft delete, tenants, role-based visibility | [Scoping](./multi-tenant.md)                        |
| Exact types for a response DTO              | [Typed results](./projections.md#name-the-row-type) |
| A CSV export or a resumable job             | [Exports and jobs](./export-and-batch.md)           |
| Unit tests without a database               | [Testing](./testing.md)                             |

## The sample schema

The examples use these models. `prisma` is your generated client.

```prisma
model User {
  id           Int       @id @default(autoincrement())
  email        String    @unique
  name         String?
  role         Role      @default(MEMBER)
  status       Status    @default(ACTIVE)
  tenantId     String
  passwordHash String
  createdAt    DateTime  @default(now())
  deletedAt    DateTime?
  profile      Profile?
  posts        Post[]

  @@index([createdAt, id])
}

model Profile {
  id        Int    @id @default(autoincrement())
  bio       String
  city      String
  followers Int
  userId    Int    @unique
  user      User   @relation(fields: [userId], references: [id])
}

model Post {
  id          String     @id @default(cuid())
  title       String
  status      PostStatus @default(DRAFT)
  views       Int        @default(0)
  publishedAt DateTime
  authorId    Int
  author      User       @relation(fields: [authorId], references: [id])

  @@index([status, publishedAt, id])
}

model AuditEvent {
  id     BigInt   @id @default(autoincrement())
  at     DateTime @unique
  action String
}
```
