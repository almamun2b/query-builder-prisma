---
title: 'Prisma pagination and filter demo'
description: 'Change filters, sorting and pagination and see the exact Prisma findMany arguments, the rows and the page metadata. Runs in your browser.'
aside: false
sidebar: false
pageClass: demo-page
---

<script setup>
import Playground from './.vitepress/theme/components/Playground.vue'
</script>

# Live demo

Change a parameter and see the Prisma call it produces. This page runs the library itself on 48 sample
users in your browser. No request leaves the page.

<Suspense><Playground /></Suspense>

## Things to try

- **Switch the database to `mysql`**: `mode: 'insensitive'` disappears, because Prisma rejects it there.
- **Choose "Missing dialect"**: the search for `dhaka` finds nothing, because the city is stored as
  `Dhaka`. Set the database to `postgresql` and the rows appear. [Why](./guides/dialects.md)
- **Choose cursor pagination**: `id` joins the sort, so users created on the same day are never
  skipped or repeated. [How it works](./guides/cursor-pagination.md)
- **Sort by `passwordHash`**: the request is refused before any query runs.
  [Validation](./examples/validation.md)

The code behind this page is
[Playground.vue](https://github.com/almamun2b/query-builder-prisma/blob/main/docs/.vitepress/theme/components/Playground.vue).
Copy-ready versions of each situation are in the [examples](./examples/index.md).
