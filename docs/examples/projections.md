---
title: 'Prisma select, include and omit examples with types'
description: 'Typed Prisma results: select fields and relations, include limited relations and counts, omit secrets, and derive a DTO type from a query.'
---

# Typed result examples

## Select fields and relations

<<< ../../examples/projections.ts#select

## Include with a limit and a count

<<< ../../examples/projections.ts#include

## Leave secrets out

<<< ../../examples/projections.ts#omit

On Prisma 5, list the fields you want with `select()` instead.

## Name the row type

<<< ../../examples/projections.ts#dto

## Use Prisma's own call

<<< ../../examples/projections.ts#passthrough

`buildArgs()` returns the arguments without running anything. That also makes it the best tool for
debugging: log it to see what is sent.

## Related

- [Select, include and omit guide](../guides/projections.md)
