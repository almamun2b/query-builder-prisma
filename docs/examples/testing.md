---
title: 'Unit test Prisma queries without a database'
description: 'Test code that uses query-builder-prisma with a few lines of fake delegate, assert on the generated arguments, and know what still needs a real database.'
---

# Test your code without a database

## Assert on the arguments

`buildArgs()` needs no database. If your function returns the builder, test what it would send:

<<< ../../test/examples/testing.test.ts#build-args

## Fake the delegate

The builder calls two methods. An object with both is enough:

<<< ../../test/examples/testing.test.ts#fake-delegate

## Reset global configuration

`configQueryBuilder()` is global to the process. Clear it between tests:

<<< ../../test/examples/testing.test.ts#reset

## What still needs a real database

A fake cannot tell you whether a filter is right, whether an index is used, or how the database compares
text. Cover those with a few integration tests against the same database you run in production.

This package does both: its unit tests use fakes, and its
[compatibility suite](https://github.com/almamun2b/query-builder-prisma/tree/main/compat) runs on real
Prisma 5, 6 and 7 clients.
