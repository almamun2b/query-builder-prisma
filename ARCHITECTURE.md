# ARCHITECTURE

> How this package is structured, why each boundary exists, and where new work is
> allowed to go. Task-level rules live in [AGENTS.md](./AGENTS.md); known
> limitations are documented in `docs/known-limitations.md`.

## The load-bearing idea

Prisma has churned almost every surface it has: import paths (v7), the type utilities, the engine. From
version 2 to 7 it kept one thing stable, the **model-delegate call shape**:

```
model.findMany({ where, orderBy, skip, take, select, include, omit, cursor, distinct })
model.count({ where })
```

This package speaks _only_ that shape, at runtime and at the type level, and imports nothing else from
Prisma. Every architectural rule below exists to protect that decision. A change that weakens it is wrong
regardless of how reasonable it looks locally.

**Prisma 8 removed that shape.** Its collections have `where().orderBy().limit().all()` and no `findMany`, so this
package supports Prisma 5, 6 and 7 only. Do not claim more than `compat/` tests. The design for an adapter is
in [docs/AUDIT.md](./docs/AUDIT.md).

## System view

```
              your application
    new QueryBuilder(prisma.user, { dialect? })
                  │  any delegate with findMany + count
                  ▼
    ┌─────────────────────────────────────┐
    │  core/query-builder.ts              │ ◀── fluent chain mutates state
    │  the ONLY stateful module           │
    └───────────┬──────────────┬──────────┘
       folds    │              │  "what is allowed here?"
       state    ▼              ▼
    ┌────────────────────┐  ┌────────────────────────┐
    │ core/conditions.ts │  │ dialects/registry.ts   │
    │ core/pagination.ts │  │  capabilities per DB   │
    │  (pure functions)  │  │  (data, not branches)  │
    └─────────┬──────────┘  └────────────────────────┘
              │  delegate.findMany({...}) / delegate.count({ where })
              ▼
    any object with the delegate call shape — Prisma 5/6/7 (tested in compat/),
    or a hand-written fake (which is how the test suite proves decoupling)
```

Type inference runs entirely at compile time and never touches Prisma:

```
   delegate type D
     │  Parameters<> / ReturnType<>          (types/delegate.ts)
     ▼
   WhereOf<D>, SelectOf<D>, IncludeOf<D>, RowElementOf<D> …
     │  walk the user's select/include spec (types/projection.ts)
     ▼
   result type of execute() — narrowed like Prisma, without Prisma
```

## Layers and dependency direction

| Layer    | Files            | May import                                           | Must never import                  |
| -------- | ---------------- | ---------------------------------------------------- | ---------------------------------- |
| contract | `src/types/*`    | each other                                           | `src/core`, `src/dialects`, Prisma |
| dialects | `src/dialects/*` | `src/dialects/capabilities`                          | `src/core`, Prisma                 |
| core     | `src/core/*`     | contracts, `dialects/registry`, sibling core modules | Prisma                             |
| entry    | `src/index.ts`   | everything                                           | —                                  |

The entry is single (`src/index.ts`) because tsup builds dual ESM+CJS from it;
anything not re-exported there does not exist for consumers.

### Module map

| Module                     | Role                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `types/delegate.ts`        | The only Prisma knowledge: the structural `findMany` + `count` contract and the `Parameters<>`/`ReturnType<>` extractors.    |
| `types/projection.ts`      | The compile-time projection engine (`ApplySelect`/`ApplyInclude`) that narrows results like Prisma's own overloads.          |
| `types/public.ts`          | User-facing option/meta types (`FilterInput`, `PaginationMeta`, …), themselves derived from the delegate.                    |
| `core/conditions.ts`       | Pure condition assembly: `stripUndefined`, dot-path expansion, `combineAnd`.                                                 |
| `core/pagination.ts`       | Pure offset/seek math: clamping, `toOffsetArgs`, `toCursorArgs`, `buildCursorPage`.                                          |
| `core/query-builder.ts`    | The fluent facade. Owns all mutable state; the only module that calls the delegate.                                          |
| `dialects/capabilities.ts` | Capability sets per database (pure data).                                                                                    |
| `dialects/registry.ts`     | `registerDialect`, `configQueryBuilder`, dialect resolution order.                                                           |
| `dialects/detect.ts`       | Built-in auto-detect hook (wired into the resolution order); v0 always returns `undefined` → falls through to `'universal'`. |

## The four invariants

1. **Zero Prisma coupling.** No runtime or type imports from `@prisma/client`,
   `prisma`, or generated code; no `dependencies`, no `peerDependencies`.
   Verified by the fake-delegate suite compiling and passing with no Prisma
   install at all.
2. **Everything is structural.** The only required shape is `findMany` + `count`.
   All argument/result types are extracted from the delegate, never hand-written.
   Lives in `types/delegate.ts`.
3. **Types degrade gracefully, never lie.** When the projection engine cannot
   mirror Prisma exactly, it widens — a narrower-than-runtime type is a
   HIGH-severity defect. Verified by the strict
   `Expect<Equal<A, B>>` assertions in `test/types/*.type-test.ts`.
4. **Dialects are a capability registry, not if-branches.** Per-DB behavior is a
   record consulted at runtime. Database names may appear only in
   `src/dialects/` — an occurrence in `src/core/` or `src/types/` is a
   review-blocking violation. Lives in `dialects/capabilities.ts` +
   `dialects/registry.ts`.

## Runtime data flow (one query)

1. Chain methods mutate private fields (`andConditions`, `orderBy`, `selectArg`,
   pagination state, …). No I/O happens yet. The exception is a method that
   changes the result type - `select()`, `include()`, and `custom()` with a
   projection: it works on a `clone()` and returns that, so differently-typed
   chains never alias one object.
2. `buildArgs()` folds state into `findMany` args with a fixed precedence:
   **explicit methods beat `custom()` args** (`.select()` over
   `custom({ select })`, `.paginate()`/`.cursorPaginate()` over
   `custom({ take })`), while conditions from every `where` source are AND-ed
   (methods, the `initialArgs` seed, `.custom({ where })`).
3. An execute path runs the delegate call(s): `execute`, `first`/`firstOrThrow`,
   `count`, `executeWithMeta` (offset; `count` + `findMany` in parallel),
   `executeWithCursor`. The last one fetches one look-ahead row to detect the next page and, with a cursor, the
   cursor row itself. `dropCursorRow` removes that row **by value** (never `skip: 1`: when the row no longer matches
   the filter, a skip would eat its successor) and `buildCursorPage` drops the look-ahead row. A cursor sort
   always ends in the unique cursor field (`withTieBreaker`): without a total order Prisma reads without a
   `LIMIT` and rows get lost. `strict` probes with one more row only when the cursor row is gone.

Cursor mode wins over offset mode when both are configured.

## State and concurrency contract

- The builder accumulates state per instance: **one builder per query;
  instances are cheap**. Sharing an instance across concurrent requests mixes
  conditions — preserve this contract in every framework recipe.
- Global dialect config (`configQueryBuilder`, the detector, the capability
  registry) lives on `globalThis` under the registered symbol
  `Symbol.for('query-builder-prisma.dialect-state')`, so ESM and CJS
  copies of the package converge on ONE config (module-scope state would
  split under a dual-package load). The per-builder `dialect`
  option remains the recommended path. Never add module-scope mutable state;
  anything genuinely global must go through this one shared store.

## The type engine in one page

- `RowElementOf<D>` extracts one row from `Awaited<ReturnType<D['findMany']>>`. For a generated client that is the
  scalar-only row.
- `RelationNodeOf<D>` finds the relations: a generated delegate carries its model description
  (`{ types: { payload } }` under a symbol) and a fluent API that returns default relation rows. Both are read
  structurally. A delegate without them still works, and its unknown relations are typed `unknown`.
- `ApplySelect`, `ApplyInclude` and `ApplyOmit` project a row and recurse into relations. Lists map over their
  element, `null` is kept, and a non-literal `boolean` flag makes its key optional.
- `ApplyProjection<Row, TArgs>` applies the projection that wins at runtime. `TArgs` is threaded through the
  builder's return type. A projection passed to `.custom()` is tracked as `customSelect`/`customInclude` and loses
  to an explicit one.
- `buildArgs()` returns `BuiltArgsOf<D, TArgs>`, the delegate's args with the literal projection, so
  `prisma.user.findMany(qb.buildArgs())` gets Prisma's own inference.
- `compat/types.ts` compares these results with Prisma's own inference on Prisma 5, 6 and 7. Where the engine is
  less precise it is _wider_, never wrong, and `docs/known-limitations.md` says so.

## Dialect system

Resolution order (first hit wins; fails soft):

1. per-builder — `new QueryBuilder(delegate, { dialect: 'mysql' })`
2. global — `configQueryBuilder({ dialect })`
3. registered auto-detector — `setDialectDetector(fn)`
4. `'universal'` — emits only arguments valid on every Prisma-supported database.

Adding a database is one entry in `DIALECT_CAPABILITIES` (or one
`registerDialect()` call); adding per-DB behavior is one new capability flag plus
entries. Neither ever touches `src/core/`. Step-by-step:
`.claude/skills/add-dialect/SKILL.md`.

## Testing architecture

| Track              | Runner                               | What belongs there                                                                         |
| ------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------ |
| runtime unit       | `npm test` (`test/unit/`)            | pure math, condition assembly, the args that are sent (recorded fake delegates)            |
| compile-time types | `npm run typecheck` (`test/types/`)  | projection shapes with strict `Expect<Equal<A, B>>`                                        |
| examples           | `npm test` (`test/examples/`)        | every snippet of the documentation, on an in-memory client that follows Prisma's semantics |
| frameworks         | `examples/frameworks/` (own package) | the recipes, on the real Express, Fastify, Hono, NestJS and Next.js                        |
| compatibility      | `compat/` (own package)              | the **built** package against real Prisma 5, 6 and 7 on SQLite and PostgreSQL              |

The first three run with **zero Prisma install** and are part of `npm run verify`: they are the standing proof of
invariant 1. The last two install their own dependencies outside the root package and run in CI. Anything that
depends on what Prisma or a database really does (ties, cursors, collations, rejected arguments) needs a compat
test: a fake only confirms what its author believed.

## Known gaps and change discipline

The user-facing list of open gaps is `docs/known-limitations.md`, published on the docs site. The audit trail
is [docs/AUDIT.md](./docs/AUDIT.md). When touching code:

- check the change does not extend a documented limitation's code path;
- add a regression test when you fix a limitation;
- update `docs/behavior-contracts.md` or `docs/known-limitations.md` in the same change.

## Extension points

| Want to…                   | Do this                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| support a new database     | one capability entry / `registerDialect()` (skill: `add-dialect`)                                                                                                                                             |
| gate behavior per DB       | add a `DialectCapabilities` flag; consume via `resolveDialect().capabilities` inside the builder method                                                                                                       |
| add a builder method       | accept only delegate-derived types; consult the registry for per-DB behavior; add unit + type tests; re-export any new public type from `src/index.ts`; document the contract in `docs/behavior-contracts.md` |
| adapt REST query params    | v2 scope (`adapters/`, separate optional entries); never inside `src/core`                                                                                                                                    |
| support a new Prisma major | add it to `compat/setup.mjs` and the CI matrix first. If the delegate still has `findMany` + `count`, nothing else changes. If not (Prisma 8), it needs an adapter: design in `docs/AUDIT.md`                 |
| add an example             | `examples/<topic>.ts` with a `#region`, a test in `test/examples/`, and `<<<` in the docs page                                                                                                                |

## Versioning

Semver applies to the public surface (`src/index.ts` exports) plus the documented
behavior contracts in `docs/behavior-contracts.md`. Zero runtime dependencies means nothing outside this
repository can force a breaking change. The published compatibility claim is what CI tests: Prisma Client 5, 6 and 7.
