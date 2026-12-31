---
title: 'Export large tables and run batch jobs with Prisma'
description: 'Iterate a large Prisma table in constant memory, stream a CSV export, and write a batch job that resumes after a crash without skipping rows.'
---

# Export and batch job examples

## Iterate a whole table

<<< ../../examples/export-and-batch.ts#iterate

Each page starts at the last id, so page 1,000 is as fast as page 1. With `skip` the database would read
and discard all earlier rows every time.

## Stream a CSV

<<< ../../examples/export-and-batch.ts#csv

Spreadsheets run cells that start with `=`, `+`, `-` or `@` as formulas. If users can write the exported
text, prefix those cells with a single quote.

## A job that resumes

<<< ../../examples/export-and-batch.ts#job

Processing usually changes the rows so that they leave the filter: `PENDING` becomes `DONE`. With plain
Prisma, `cursor` and `skip: 1` then lose one row per batch, because the row to be skipped is already gone
from the result. The builder checks the cursor row by value and loses none.

If two workers run at the same time they read the same rows. Claim rows first, for example with
`SELECT … FOR UPDATE SKIP LOCKED` in a raw query.

::: tip Deleting rows while you page
A deleted cursor row is different: Prisma cannot find the position and returns an empty page. When the job
deletes rows, do not use a cursor. Read the first page again until it is empty.
:::

## Related

- [Cursor pagination guide](../guides/cursor-pagination.md)
- [Performance](../guides/performance.md)
