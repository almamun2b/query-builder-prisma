/**
 * Structural projection engine (ARCHITECTURE.md, invariant 3).
 *
 * Narrows the output type of `findMany` according to the accumulated
 * `select`/`include` arguments — without importing a single Prisma type.
 * Scalars come from the model's own row type. Relations are not on it (Prisma's generic
 * `findMany` resolves to the scalar-only row), so they are read from the delegate itself:
 * see `RelationNodeOf`.
 *
 * Degradation rule: when Prisma's exact semantics can't be mirrored, the result
 * is the *wider but correct* type — never a wrong one.
 */
import type {
  FindManyArgsOf,
  PayloadShape,
  PrismaModelDelegate,
  RelationNodeOf,
  RowElementOf,
} from './delegate';

/** Keys of a select/include spec that are "on" (`true`, a nested spec or a non-literal boolean). */
type TruthyKeys<S> = {
  [K in keyof S]-?: NonNullable<S[K]> extends false ? never : K;
}[keyof S];

/**
 * True when a spec flag certainly selects its key: it can be neither `false` nor
 * `undefined`. A non-literal `boolean` (e.g. a value typed as Prisma's own `UserSelect`)
 * may or may not select, so the key is optional in the result.
 */
type IsDefinite<V> = undefined extends V ? false : false extends V ? false : true;

type DefiniteKeys<S> = {
  [K in TruthyKeys<S>]: IsDefinite<S[K & keyof S]> extends true ? K : never;
}[TruthyKeys<S>];

type MaybeKeys<S> = Exclude<TruthyKeys<S>, DefiniteKeys<S>>;

/** Flatten an intersection into one object type (keeps modifiers, keeps `Equal<>` strict). */
type Simplify<T> = { [K in keyof T]: T[K] };

/**
 * The value of one selected/included key. Keys on the row are projected through their
 * spec. `_count` is not a row field in Prisma but is a valid key. Any other key is a relation:
 * exact when the delegate describes it (`Node`), otherwise `unknown` (wider, never dropped).
 */
type KeyValue<Row, S, K, Node> = K extends keyof Row
  ? ProjectField<Row[K], S[K & keyof S]>
  : K extends '_count'
    ? CountValue<S[K & keyof S], Node>
    : Node extends { payload: { objects: infer Relations } }
      ? K extends keyof Relations
        ? ProjectRelation<Relations[K], FluentResult<Node, K>, S[K & keyof S]>
        : unknown
      : unknown;

/**
 * The value of `_count`: exactly the named relations for `{ select: { posts: true } }`. `true`
 * counts every list relation, which only a described delegate can name.
 */
type CountValue<Spec, Node> = Spec extends { select: infer C }
  ? Simplify<{ [K in DefiniteKeys<C>]: number } & { [K in MaybeKeys<C>]?: number }>
  : Node extends { payload: { objects: infer Relations } }
    ? {
        [K in keyof Relations as Relations[K] extends readonly unknown[] ? K : never]: number;
      }
    : Record<string, number>;

/** What the delegate's fluent API (`prisma.user.findFirstOrThrow().posts()`) returns for `K`. */
type FluentResult<Node, K> = Node extends { fluent: infer F }
  ? K extends keyof F
    ? F[K] extends (...args: never[]) => infer R
      ? R
      : never
    : never
  : never;

/**
 * Default row of a relation. The fluent API knows fields hidden by the client-wide `omit`
 * option; the bare payload does not, so without it every field is optional.
 */
type RelationRow<Payload extends PayloadShape, Fluent> = [Fluent] extends [never]
  ? Partial<Payload['scalars']>
  : NonNullable<Awaited<Fluent>> extends readonly (infer E)[]
    ? E
    : NonNullable<Awaited<Fluent>>;

/** Project a relation the delegate describes. Lists map over their element; `null` is kept. */
type ProjectRelation<Relation, Fluent, Spec> = Relation extends readonly (infer E)[]
  ? ProjectPayload<E, Fluent, Spec>[]
  : Relation extends null
    ? null
    : ProjectPayload<Relation, Fluent, Spec>;

type ProjectPayload<Payload, Fluent, Spec> = Payload extends PayloadShape
  ? ApplyRelationSpec<
      RelationRow<Payload, Fluent>,
      // An explicit nested select returns a field even when the client omits it by default.
      Payload['scalars'],
      Spec,
      { payload: Payload; fluent: Fluent }
    >
  : unknown;

type ApplyRelationSpec<Row, Scalars, Spec, Node> = Spec extends { select: infer S }
  ? ApplySelect<Scalars, S, Node>
  : Spec extends { omit: infer O }
    ? Spec extends { include: infer I }
      ? ApplyInclude<ApplyOmit<Row, O>, I, Node>
      : ApplyOmit<Row, O>
    : Spec extends { include: infer I }
      ? ApplyInclude<Row, I, Node>
      : // A spec held in a wide variable: a projection may or may not be in it.
        [Extract<keyof Exclude<Spec, boolean>, 'select' | 'include' | 'omit'>] extends [never]
        ? Row
        : unknown;

/**
 * Apply a `select` spec to a row: only selected fields remain, nested selects
 * recurse into relation element types. Keys flagged with a non-literal `boolean`
 * are optional.
 */
export type ApplySelect<Row, S, Node = unknown> = Simplify<
  { [K in DefiniteKeys<S>]: KeyValue<Row, S, K, Node> } & {
    [K in MaybeKeys<S>]?: KeyValue<Row, S, K, Node>;
  }
>;

/**
 * Apply an `include` spec to a row: all base fields stay and included relations are
 * projected (recursively when the include carries a nested `select`). Same key rules as
 * {@link ApplySelect}.
 */
export type ApplyInclude<Row, I, Node = unknown> = [MaybeKeys<I>] extends [never]
  ? Row & { [K in DefiniteKeys<I>]: KeyValue<Row, I, K, Node> }
  : Row & { [K in DefiniteKeys<I>]: KeyValue<Row, I, K, Node> } & {
      [K in MaybeKeys<I>]?: KeyValue<Row, I, K, Node>;
    };

/**
 * Apply an `omit` spec to a row: omitted fields disappear, the rest stays. A key flagged with a
 * non-literal `boolean` may or may not be omitted, so it becomes optional.
 */
export type ApplyOmit<Row, O> = Simplify<
  Omit<Row, TruthyKeys<O>> & { [K in MaybeKeys<O> & keyof Row]?: Row[K] }
>;

/** Project one field (`Field`) according to its select/include `Spec`. */
type ProjectField<Field, Spec> = Spec extends true
  ? Field
  : Spec extends { select: infer Sub }
    ? ProjectNested<Field, Sub>
    : Spec extends { include: infer Sub }
      ? ProjectNestedInclude<Field, Sub>
      : Spec extends { omit: infer Sub }
        ? ProjectNestedOmit<Field, Sub>
        : Field;

/**
 * Project a relation field through a `select`. Only the selected keys remain.
 * Lists map over their element; optionality (`| null | undefined`) is preserved
 * exactly.
 */
type ProjectNested<Field, Sub> = Field extends readonly (infer E)[]
  ? ApplySelect<E, Sub>[]
  : | ApplySelect<NonNullable<Field>, Sub>
    | (undefined extends Field ? undefined : never)
    | (null extends Field ? null : never);

/**
 * Project a relation field through an `include`. Unlike select, include keeps
 * the relation's own fields — the element is intersected with its projection
 * via `ApplyInclude`. Lists map over their element; optionality is
 * preserved exactly.
 */
type ProjectNestedInclude<Field, Sub> = Field extends readonly (infer E)[]
  ? ApplyInclude<E, Sub>[]
  : | ApplyInclude<NonNullable<Field>, Sub>
    | (undefined extends Field ? undefined : never)
    | (null extends Field ? null : never);

/** Project a relation field through a nested `omit`. */
type ProjectNestedOmit<Field, Sub> = Field extends readonly (infer E)[]
  ? ApplyOmit<E, Sub>[]
  : | ApplyOmit<NonNullable<Field>, Sub>
    | (undefined extends Field ? undefined : never)
    | (null extends Field ? null : never);

/**
 * The row shape produced by a `findMany` call with the given accumulated args.
 * With no `select`/`include`, this is the full model row (identity).
 *
 * Precedence mirrors the runtime: an explicit `.select()`/`.include()` (`select`/`include`
 * in `TArgs`) always beats a projection that arrived through `.custom()`
 * (`customSelect`/`customInclude`). An `.omit()` combines with an include of either kind and
 * beats a `custom()` select.
 */
export type ApplyProjection<Row, TArgs, Node = unknown> = TArgs extends { select: infer S }
  ? ApplySelect<Row, S, Node>
  : TArgs extends { omit: infer O }
    ? ApplyAnyInclude<ApplyOmit<Row, O>, TArgs, Node>
    : TArgs extends { include: infer I }
      ? ApplyInclude<Row, I, Node>
      : TArgs extends { customSelect: infer S }
        ? ApplySelect<Row, S, Node>
        : ApplyAnyInclude<Row, TArgs, Node>;

type ApplyAnyInclude<Row, TArgs, Node> = TArgs extends { include: infer I }
  ? ApplyInclude<Row, I, Node>
  : TArgs extends { customInclude: infer I }
    ? ApplyInclude<Row, I, Node>
    : Row;

/** One row of {@link FindResultOf}. */
export type FindRowOf<D extends PrismaModelDelegate, TArgs> = ApplyProjection<
  RowElementOf<D>,
  TArgs,
  RelationNodeOf<D>
>;

/** The array a builder's `execute()` resolves to for the given delegate + args. */
export type FindResultOf<D extends PrismaModelDelegate, TArgs> = FindRowOf<D, TArgs>[];

/**
 * The `select`/`include`/`omit` part of the accumulated args, as Prisma's own `findMany` expects it.
 * Intersected into {@link QueryBuilder.buildArgs} so that `prisma.user.findMany(qb.buildArgs())`
 * infers the exact native result type. Mirrors {@link ApplyProjection}'s precedence.
 */
export type ProjectionArgs<TArgs> = TArgs extends { select: infer S }
  ? { select: S }
  : TArgs extends { omit: infer O }
    ? { omit: O } & IncludeArgs<TArgs>
    : TArgs extends { include: infer I }
      ? { include: I }
      : TArgs extends { customSelect: infer S }
        ? { select: S }
        : IncludeArgs<TArgs>;

type IncludeArgs<TArgs> = TArgs extends { include: infer I }
  ? { include: I }
  : TArgs extends { customInclude: infer I }
    ? { include: I }
    : unknown;

/**
 * Return type of {@link QueryBuilder.buildArgs}: the delegate's own `findMany` args with the
 * tracked `select`/`include` replacing the wide optional ones. Keeping both would leave Prisma's
 * result type seeing an optional `select`/`include` next to the literal one and over-claim fields.
 */
export type BuiltArgsOf<D extends PrismaModelDelegate, TArgs> =
  unknown extends ProjectionArgs<TArgs>
    ? FindManyArgsOf<D>
    : Omit<FindManyArgsOf<D>, 'select' | 'include' | keyof ProjectionArgs<TArgs>> &
        ProjectionArgs<TArgs>;
