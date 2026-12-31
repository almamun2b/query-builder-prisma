/**
 * Structural contracts — the ONLY knowledge this package has about Prisma.
 *
 * Nothing here imports Prisma. Any object exposing `findMany` + `count` with the
 * Prisma Client delegate call shape satisfies these contracts: Prisma 5, 6 and 7.
 * Prisma 8 replaced that API (`.where(...).all()`), so its collections do not.
 */

/**
 * Minimal structural contract every Prisma model delegate (e.g. `prisma.user`)
 * already satisfies. Used only as an upper bound so the concrete delegate type is
 * preserved at call sites while keeping our classes generic.
 */
export interface PrismaModelDelegate {
  findMany: (...args: never[]) => unknown;
  count: (...args: never[]) => unknown;
}

/** `findMany` arguments for the given delegate, derived from the delegate itself. */
export type FindManyArgsOf<D extends PrismaModelDelegate> = NonNullable<
  Parameters<D['findMany']>[0]
>;

/** `where` input of the model, derived from the delegate. */
export type WhereOf<D extends PrismaModelDelegate> = NonNullable<FindManyArgsOf<D>['where']>;

/** `select` input of the model, derived from the delegate. */
export type SelectOf<D extends PrismaModelDelegate> = NonNullable<FindManyArgsOf<D>['select']>;

/** `include` input of the model, derived from the delegate. */
export type IncludeOf<D extends PrismaModelDelegate> = NonNullable<FindManyArgsOf<D>['include']>;

/**
 * `omit` input of the model, derived from the delegate. `never` when the delegate has no `omit`
 * (it became generally available in Prisma 6.2).
 */
export type OmitOf<D extends PrismaModelDelegate> =
  FindManyArgsOf<D> extends { omit?: infer O } ? NonNullable<O> : never;

/** Scalar/relation keys that can be referenced from a model's `where` input. */
export type WhereKeyOf<D extends PrismaModelDelegate> = keyof WhereOf<D> & string;

/** `orderBy` input of the model, derived from the delegate. */
export type OrderByOf<D extends PrismaModelDelegate> = NonNullable<FindManyArgsOf<D>['orderBy']>;

/** Keys that can be used to order a model's results. */
export type OrderKeyOf<D extends PrismaModelDelegate> =
  OrderByOf<D> extends infer O
    ? O extends readonly unknown[]
      ? keyof O[number] & string
      : keyof O & string
    : never;

/** The rows array `findMany` resolves to, derived from the delegate. */
export type RowsOf<D extends PrismaModelDelegate> = Awaited<ReturnType<D['findMany']>>;

/** A single row of the model, derived from the delegate. */
export type RowElementOf<D extends PrismaModelDelegate> =
  RowsOf<D> extends readonly (infer E)[] ? E : never;

/** What a model looks like in a generated client's type registry: scalars and related models. */
export interface PayloadShape {
  objects: object;
  scalars: object;
}

/**
 * How the projection engine walks relations. Every generated delegate (Prisma 5, 6 and 7)
 * carries its model description under a symbol index, and its fluent API gives each relation's
 * default row. Both are optional extras read structurally: a delegate without them (a fake, a
 * future client) resolves to `unknown`, and its undescribed relations are typed `unknown`.
 */
export type RelationNodeOf<D> = D extends { [K: symbol]: { types: { payload: infer P } } }
  ? P extends PayloadShape
    ? { payload: P; fluent: FluentOf<D> }
    : unknown
  : unknown;

type FluentOf<D> = D extends { findFirstOrThrow: (...args: never[]) => infer R } ? R : never;
