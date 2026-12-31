---
title: 'Functions, constants and errors'
description: 'Dialect functions, pagination constants and the error classes QueryInputError and NoResultError exported by query-builder-prisma.'
---

# Functions, constants and errors

## Errors

### QueryInputError

Thrown when a value that usually comes from a request is refused, always before a query is
sent. Answer it with a 400.

```ts
class QueryInputError extends Error {
  readonly param: string;
}
```

| `param`      | Thrown by                        | Reason                                                  |
| ------------ | -------------------------------- | ------------------------------------------------------- |
| `searchText` | `search()`                       | not a string                                            |
| `sortBy`     | `sortBy()`                       | not a string, or not in `allowed`                       |
| `sortOrder`  | `sortBy()`                       | not `'asc'` or `'desc'`                                 |
| `cursor`     | `cursorPaginate()`               | does not fit `cursorType`                               |
| `page`       | `paginate()`, execute methods    | out of range, with `strictNumbers`                      |
| `limit`      | `paginate()`, `cursorPaginate()` | out of range, with `strictNumbers`                      |
| the key      | methods that take field names    | `__proto__`, `constructor` or `prototype` used as a key |

### NoResultError

Thrown by [`firstOrThrow()`](./query-builder.md#firstorthrow) when no row matches. Answer it with a 404.

Mistakes in your code, such as `execute()` after `cursorPaginate()`, throw a plain `Error`.
[An error handler for both](../examples/validation.md#errors-to-http-responses)

## Dialects

See [Databases](../guides/dialects.md) for when you need these.

### configQueryBuilder

```ts
configQueryBuilder({ dialect: 'postgresql' });
```

Sets the default dialect for all builders in the process.

### registerDialect

```ts
registerDialect('my-database', { caseInsensitiveMode: true, caseInsensitiveCollation: false });
```

Adds a database, or replaces the capabilities of a known one.

### setDialectDetector

```ts
setDialectDetector(() => process.env.DB_PROVIDER);
```

Registers a function that names the dialect. It is asked when neither the builder nor `configQueryBuilder()` names one.
If it throws or returns `undefined`, the fallback is used.

### resolveDialect

```ts
resolveDialect(); // { name: 'postgresql', capabilities: { … } }
resolveDialect('postgres'); // { name: 'universal', … }: the name is unknown
```

Shows which dialect applies. Useful when a search does not ignore case.

### resetDialectConfig

Clears the global dialect and the detector. Meant for [tests](../examples/testing.md#reset-global-configuration).

### detectDialect

The built-in detector. It returns `undefined` in this version: the package does not guess your database.

## Constants

| Constant               | Value     | Meaning                                                      |
| ---------------------- | --------- | ------------------------------------------------------------ |
| `DEFAULT_PAGE_SIZE`    | 10        | page size when none is given                                 |
| `MAX_PAGE_SIZE`        | 1,000     | largest page size                                            |
| `MAX_SKIP`             | 100,000   | most rows that offset pagination skips                       |
| `DIALECT_CAPABILITIES` | an object | the built-in [capabilities](./types.md#dialects) by database |
