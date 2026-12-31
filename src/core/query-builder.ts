import type {
  FindManyArgsOf,
  IncludeOf,
  OmitOf,
  OrderByOf,
  OrderKeyOf,
  PrismaModelDelegate,
  SelectOf,
  WhereOf,
} from '../types/delegate';
import type { BuiltArgsOf, FindResultOf, FindRowOf } from '../types/projection';
import type {
  CursorDirection,
  CursorMeta,
  CursorType,
  CursorValue,
  FilterInput,
  PageNumberInput,
  PaginationMeta,
  PaginationMetaNoTotal,
  RangeBound,
  RangeInput,
  SearchFieldOf,
  SortOrder,
} from '../types/public';
import {
  combineAnd,
  deepStripUndefined,
  expandDotPath,
  isPlainObject,
  stripUndefined,
} from './conditions';
import {
  buildCursorPage,
  buildPaginationMeta,
  clampLimit,
  coerceCursor,
  clampPage,
  toNumber,
  toCursorArgs,
  toOffsetArgs,
  withTieBreaker,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_SKIP,
} from './pagination';
import type { ExactCursorFlags } from './pagination';
import { NoResultError, QueryInputError } from './errors';
import { resolveDialect } from '../dialects/registry';
import type { Dialect } from '../dialects/capabilities';

/** Options accepted by the {@link QueryBuilder} constructor. */
export interface QueryBuilderOptions<D extends PrismaModelDelegate> {
  /** Seed `findMany` args, e.g. `{ where: { deletedAt: null } }` (prepended to every `where`). */
  initialArgs?: FindManyArgsOf<D> | undefined;
  /**
   * Per-builder dialect override. When omitted: global `configQueryBuilder()`
   * config → registered auto-detector → `'universal'` (always-valid args). Names added with
   * `registerDialect()` are accepted too.
   */
  dialect?: Dialect | (string & {}) | undefined;
  /**
   * Throw on out-of-range pagination input instead of clamping silently:
   * limits outside `[1, 1000]`, pages below 1, fractions, or a computed `skip` beyond
   * `MAX_SKIP`. Defaults to clamping.
   */
  strictNumbers?: boolean | undefined;
}

/**
 * Meta type of {@link QueryBuilder.executeWithMeta} for the given options. A flag that is only
 * known to be a `boolean` at compile time can produce either shape, so the result is the union.
 */
type MetaOf<O extends { includeTotal?: boolean }> = 'includeTotal' extends keyof O
  ? [O['includeTotal']] extends [false]
    ? PaginationMetaNoTotal
    : [O['includeTotal']] extends [true | undefined]
      ? PaginationMeta
      : PaginationMeta | PaginationMetaNoTotal
  : PaginationMeta;

/** `TArgs` after `.select()`: it replaces every other projection. */
type WithSelect<TArgs, S> = Omit<
  TArgs,
  'select' | 'include' | 'omit' | 'customSelect' | 'customInclude'
> & { select: S };

/** `TArgs` after `.include()`: replaces a select, keeps an `.omit()`. */
type WithInclude<TArgs, I> = Omit<
  TArgs,
  'select' | 'include' | 'customSelect' | 'customInclude'
> & { include: I };

/** `TArgs` after `.omit()`: replaces a select, keeps an include of either source. */
type WithOmit<TArgs, O> = Omit<TArgs, 'select' | 'omit' | 'customSelect'> & { omit: O };

/**
 * `TArgs` after `.custom(C)`, mirroring `resolveProjection()`: a literal `select`/`include` in `C`
 * is tracked only when no explicit `.select()`/`.include()` exists (explicit methods win at
 * runtime). Among `custom()` calls a `select` beats an `include` regardless of order, a later
 * call of the same kind replaces the earlier one, and an `undefined`/`null` value changes nothing.
 */
type WithCustom<TArgs, C> = TArgs extends { select: unknown } | { include: unknown }
  ? TArgs
  : C extends { select: infer S }
    ? [NonNullable<S>] extends [never]
      ? WithCustomInclude<TArgs, C>
      : TArgs extends { omit: unknown }
        ? WithCustomInclude<TArgs, C>
        : Omit<TArgs, 'customSelect' | 'customInclude'> & { customSelect: NonNullable<S> }
    : WithCustomInclude<TArgs, C>;

type WithCustomInclude<TArgs, C> = C extends { include: infer I }
  ? [NonNullable<I>] extends [never]
    ? TArgs
    : TArgs extends { customSelect: unknown }
      ? TArgs
      : Omit<TArgs, 'customSelect' | 'customInclude'> & { customInclude: NonNullable<I> }
  : TArgs;

/** Resolved pagination handed to `compose()`; keeps the execute methods free of state writes. */
type Paging = OffsetPaging | CursorPaging;

interface OffsetPaging {
  kind: 'offset';
  page: number | string;
  limit: number | string;
}

interface CursorPaging {
  kind: 'cursor';
  cursor: CursorValue | undefined;
  limit: number | string | undefined;
  direction: CursorDirection;
  field: string;
  strict: boolean;
}

function describeType(value: unknown): string {
  return Array.isArray(value) ? 'an array' : typeof value;
}

/**
 * Generic, reusable and fully type-safe query builder for any Prisma model
 * delegate: Prisma Client 5, 6 and 7 (see ARCHITECTURE.md).
 *
 * All option types (`where`, `select`, `include`, `orderBy`, ...) are inferred
 * structurally from the delegate passed to the constructor — nothing is imported
 * from Prisma, so the class depends only on the `findMany` + `count` call shape.
 *
 * The result type of `execute()` is narrowed by `.select()` / `.include()` via a
 * structural projection engine, mirroring Prisma's own behaviour.
 *
 * @typeParam D - The Prisma model delegate, e.g. `typeof prisma.user`.
 * @typeParam TArgs - Accumulated `findMany` args. Defaults to no projection.
 *
 * @example
 * const result = await new QueryBuilder(prisma.user)
 *   .search({ searchText, fields: ['email', 'username'] })
 *   .filter({ role, status })
 *   .range({ createdAt: { from, to }, 'avatar.size': { from: min, to: max } })
 *   .sortBy({ sortBy: 'createdAt', sortOrder: 'desc' })
 *   .paginate({ page: 1, limit: 10 })
 *   .select({ id: true, email: true })
 *   .execute();
 */
export class QueryBuilder<D extends PrismaModelDelegate, TArgs = object> {
  private readonly delegate: D;
  private readonly dialect: string | undefined;
  private readonly strictNumbers: boolean;
  private readonly andConditions: object[] = [];
  private customArgs: Record<string, unknown> = {};
  /**
   * The `initialArgs` seed `where` plus every `.custom({ where })`, AND-merged.
   * Kept out of `customArgs` so a later `.custom({ where })` merges with the
   * seed instead of replacing it (the seed carries safety filters).
   */
  private customWhere: unknown;
  /**
   * `select`/`include` from the `initialArgs` seed and `.custom()`. Kept apart from the explicit
   * `.select()`/`.include()` so {@link resolveProjection} can apply one fixed precedence and
   * never emit both keys (Prisma rejects `select` together with `include`).
   */
  private customSelect: object | undefined;
  private customInclude: object | undefined;
  private orderByArg: object | undefined;
  private selectArg: object | undefined;
  private includeArg: object | undefined;
  private omitArg: object | undefined;
  private page: number | string | undefined;
  private limit: number | string | undefined;
  private cursorActive = false;
  private cursor: CursorValue | undefined;
  private cursorLimit: number | string | undefined;
  private cursorDirection: CursorDirection = 'forward';
  private cursorField: string = 'id';
  private cursorStrict = false;

  /**
   * @param delegate - The Prisma delegate to query (e.g. `prisma.user`).
   * @param options - Optional seed args, a dialect override, or `strictNumbers`.
   */
  constructor(delegate: D, options?: QueryBuilderOptions<D>) {
    this.delegate = delegate;
    this.dialect = options?.dialect;
    this.strictNumbers = options?.strictNumbers ?? false;
    if (options?.initialArgs) {
      // Same hardening as `.custom()`: refuse prototype keys, strip `undefined` at any depth.
      const { where, select, include, ...rest } = deepStripUndefined(
        options.initialArgs as Record<string, unknown>,
      );
      this.customArgs = { ...rest };
      this.customWhere = where;
      this.customSelect = (select ?? undefined) as object | undefined;
      this.customInclude = (include ?? undefined) as object | undefined;
    }
  }

  /**
   * `contains` across the provided string fields, OR-ed together. No condition
   * is added when `searchText` is empty or whitespace-only. A dot path reaches a to-one
   * relation (`'profile.bio'`).
   *
   * Dialect-aware: adds `mode: 'insensitive'` only where Prisma accepts it (see
   * `caseInsensitiveMode` in `src/dialects/capabilities.ts`); everywhere else
   * the bare `contains` relies on the database's collation. Configure the dialect: without one
   * the match is case-SENSITIVE on databases that need `mode`.
   */
  search(params: {
    searchText?: string | null | undefined;
    fields: readonly SearchFieldOf<D>[];
  }): this {
    const raw: unknown = params.searchText;
    if (raw !== undefined && raw !== null && typeof raw !== 'string') {
      // e.g. Express `?q=a&q=b` -> array. Silently dropping it would widen the query.
      throw new QueryInputError(
        'searchText',
        `search(): searchText must be a string, got ${describeType(raw)}.`,
      );
    }
    const text = raw?.trim();
    const fields = params.fields;
    if (text && fields.length > 0) {
      const { capabilities } = resolveDialect(this.dialect);
      this.andConditions.push({
        OR: fields.map((field) => {
          // One match object per arm — never a shared reference.
          const match: Record<string, unknown> = { contains: text };
          if (capabilities.caseInsensitiveMode) {
            match.mode = 'insensitive';
          }
          const condition = expandDotPath(field, match);
          if (Object.keys(condition).length === 0) {
            // An empty OR arm matches every row.
            throw new Error('search(): a field name is empty.');
          }
          return condition;
        }),
      });
    }
    return this;
  }

  /**
   * Adds an equality/operator filter. Accepts a partial Prisma `where` object;
   * `undefined` values are ignored so optional query params are safe to pass.
   */
  filter(filters: FilterInput<D>): this {
    if (filters === undefined || filters === null) {
      return this;
    }
    const cleaned = stripUndefined(filters);
    if (Object.keys(cleaned).length > 0) {
      this.andConditions.push(cleaned);
    }
    return this;
  }

  /**
   * Adds `gte`/`lte` range conditions. Keys may be dot-paths to reach relations
   * or nested objects (e.g. `'avatar.size'`). Bounds left `undefined` or `null` are
   * skipped; a field is only added when at least one bound is present.
   */
  range(ranges: Record<string, RangeInput>): this {
    for (const [path, bound] of Object.entries(ranges ?? {})) {
      if (bound === undefined || bound === null) {
        continue;
      }
      const condition: Record<string, RangeBound> = {};
      if (bound.from !== undefined && bound.from !== null) {
        condition.gte = bound.from;
      }
      if (bound.to !== undefined && bound.to !== null) {
        condition.lte = bound.to;
      }
      if (Object.keys(condition).length > 0) {
        const expanded = expandDotPath(path, condition);
        if (Object.keys(expanded).length > 0) {
          this.andConditions.push(expanded);
        }
      }
    }
    return this;
  }

  /** Adds an arbitrary, fully-typed Prisma `where` condition. */
  where(condition: WhereOf<D>): this {
    if (condition === undefined || condition === null) {
      return this;
    }
    const cleaned = stripUndefined(condition as Record<string, unknown>);
    if (Object.keys(cleaned).length > 0) {
      this.andConditions.push(cleaned);
    }
    return this;
  }

  /**
   * Sets `orderBy` from a single key. No-op when `sortBy` is not provided.
   * Dot paths expand like `.range()` (`'avatar.size'` → `{ avatar: { size } }`).
   * For multi-key or nested relation sorts use {@link orderBy}.
   *
   * When `sortBy` comes from a request, pass `allowed`: a field outside that list throws a
   * {@link QueryInputError} instead of letting the client order by any column or relation.
   * `sortOrder` must be `'asc'` or `'desc'`; missing or empty means `'desc'`.
   */
  sortBy(params: {
    sortBy?: OrderKeyOf<D> | (string & {}) | null | undefined;
    sortOrder?: SortOrder | null | undefined;
    allowed?: readonly (OrderKeyOf<D> | (string & {}))[] | undefined;
  }): this {
    const field: unknown = params.sortBy;
    if (field === undefined || field === null || field === '') {
      return this;
    }
    if (typeof field !== 'string') {
      // e.g. Express `?sort=a&sort=b` -> array.
      throw new QueryInputError(
        'sortBy',
        `sortBy(): sortBy must be a string, got ${describeType(field)}.`,
      );
    }
    if (params.allowed && !params.allowed.includes(field)) {
      throw new QueryInputError(
        'sortBy',
        `sortBy(): "${field}" is not a sortable field. Allowed: ${params.allowed.join(', ')}.`,
      );
    }
    const order: unknown = params.sortOrder || 'desc';
    if (order !== 'asc' && order !== 'desc') {
      throw new QueryInputError(
        'sortOrder',
        `sortBy(): sortOrder must be "asc" or "desc", got ${
          typeof order === 'string' ? `"${order}"` : describeType(order)
        }.`,
      );
    }
    const expanded = expandDotPath(field, order);
    if (Object.keys(expanded).length > 0) {
      this.orderByArg = expanded;
    }
    return this;
  }

  /**
   * Sets `orderBy` verbatim from the full Prisma shape: arrays for multi-key
   * sorts, nested relation order objects. `.sortBy()` remains the single-key
   * convenience — the latest of the two calls wins.
   */
  orderBy(order: OrderByOf<D>): this {
    this.orderByArg = order as object;
    return this;
  }

  /**
   * Configures `skip`/`take` from a 1-based page number and page size. Numeric strings are
   * accepted, so query-string values can be passed as they are.
   */
  paginate(params: { page?: PageNumberInput; limit?: PageNumberInput }): this {
    this.assertPage(params.page);
    this.assertLimit(params.limit);
    this.page = params.page ?? 1;
    this.limit = params.limit ?? DEFAULT_PAGE_SIZE;
    return this;
  }

  /**
   * Configures cursor-based ("seek") pagination. Use {@link executeWithCursor}
   * to run the query and obtain `next`/`prev` cursors.
   *
   * - `cursor` is the value of `cursorField` from the edge row of the previous
   *   page (omit it for the first page). Strings, numbers, bigints and Dates are
   *   accepted; Dates serialize to ISO-8601 in the returned cursors.
   * - `cursorType` converts `cursor` to the type of `cursorField` before it reaches
   *   Prisma: the returned `meta` cursors are strings, and Prisma rejects a string for an
   *   `Int`/`BigInt`/`DateTime` field, so pass `'number'`, `'bigint'` or `'date'` when the
   *   cursor comes back from a query string. Default `'string'` = pass through unchanged.
   *   An unconvertible cursor throws here, before any query is sent.
   * - `direction` walks `'forward'` (next) or `'backward'` (previous).
   * - `cursorField` is the unique column that identifies a row (default `id`). It does not have
   *   to be the sort column: keep `id` and sort by anything. When the sort does not contain it,
   *   it is appended as a tie-breaker, so rows with equal sort values are never skipped or
   *   repeated.
   * - `strict` spends one extra 1-row probe query to make `hasNextPage` /
   *   `hasPrevPage` exact instead of optimistic when the cursor row was deleted or no longer
   *   matches the filters.
   *
   * Takes precedence over {@link paginate} when both are set.
   */
  cursorPaginate(params: {
    cursor?: CursorValue | null | undefined;
    cursorType?: CursorType | undefined;
    limit?: PageNumberInput;
    direction?: CursorDirection | undefined;
    cursorField?: OrderKeyOf<D> | (string & {}) | undefined;
    strict?: boolean | undefined;
  }): this {
    this.assertLimit(params.limit);
    this.cursorActive = true;
    this.cursor = coerceCursor(params.cursor, params.cursorType ?? 'string');
    this.cursorLimit = params.limit ?? undefined;
    this.cursorDirection = params.direction ?? 'forward';
    this.cursorField = params.cursorField ?? 'id';
    this.cursorStrict = params.strict ?? false;
    return this;
  }

  /**
   * Returns an independent copy of this builder: same filters, sorting, pagination, custom args,
   * projection and cursor settings, sharing no mutable state. Use it to branch one base query
   * into several (`base.clone().filter(...)`). {@link select}, {@link include}, {@link omit} and a
   * {@link custom} call carrying a projection clone for you.
   */
  clone(): QueryBuilder<D, TArgs> {
    const copy = new QueryBuilder<D, TArgs>(this.delegate, {
      dialect: this.dialect,
      strictNumbers: this.strictNumbers,
    });
    copy.andConditions.push(...this.andConditions);
    copy.customArgs = { ...this.customArgs };
    copy.customWhere = this.customWhere;
    copy.customSelect = this.customSelect;
    copy.customInclude = this.customInclude;
    copy.orderByArg = this.orderByArg;
    copy.selectArg = this.selectArg;
    copy.includeArg = this.includeArg;
    copy.omitArg = this.omitArg;
    copy.page = this.page;
    copy.limit = this.limit;
    copy.cursorActive = this.cursorActive;
    copy.cursor = this.cursor;
    copy.cursorLimit = this.cursorLimit;
    copy.cursorDirection = this.cursorDirection;
    copy.cursorField = this.cursorField;
    copy.cursorStrict = this.cursorStrict;
    return copy;
  }

  /**
   * Projects fields with Prisma `select`. The result type of `execute()` is
   * narrowed to exactly the selected shape. Clears any active `.include()`/`.omit()`.
   *
   * Returns a NEW builder (the type changes, so the original must not alias it): keep using
   * the returned value. The builder you called it on is left untouched.
   */
  select<TSelect extends SelectOf<D>>(
    select: TSelect,
  ): QueryBuilder<D, WithSelect<TArgs, TSelect>> {
    const next = this.clone();
    next.selectArg = select;
    next.includeArg = undefined;
    next.omitArg = undefined;
    return next as unknown as QueryBuilder<D, WithSelect<TArgs, TSelect>>;
  }

  /**
   * Eager-loads relations with Prisma `include`. The result type of `execute()`
   * is widened with the included relations. Clears any active `.select()`.
   *
   * Returns a NEW builder, like {@link select}: keep using the returned value.
   */
  include<TInclude extends IncludeOf<D>>(
    include: TInclude,
  ): QueryBuilder<D, WithInclude<TArgs, TInclude>> {
    const next = this.clone();
    next.includeArg = include;
    next.selectArg = undefined;
    return next as unknown as QueryBuilder<D, WithInclude<TArgs, TInclude>>;
  }

  /**
   * Leaves fields out with Prisma `omit` (Prisma 6 and later): the result type loses exactly those
   * fields. Combines with `.include()`; clears any active `.select()`, because Prisma rejects
   * the two together.
   *
   * Returns a NEW builder, like {@link select}: keep using the returned value.
   */
  omit<TOmit extends OmitOf<D>>(omit: TOmit): QueryBuilder<D, WithOmit<TArgs, TOmit>> {
    const next = this.clone();
    next.omitArg = omit;
    next.selectArg = undefined;
    return next as unknown as QueryBuilder<D, WithOmit<TArgs, TOmit>>;
  }

  /**
   * Merges raw `findMany` args, e.g. `cursor`, `distinct` or a custom `where`.
   * Values that are `undefined` are stripped at any depth, so
   * `custom({ distinct: undefined })` cannot overwrite an earlier value. A
   * custom `where` is AND-ed with the `initialArgs` seed and any
   * previous custom `where` — it never replaces them. Successive
   * custom `where`s may nest `{ AND: [...] }` groups; Prisma treats that
   * identically.
   *
   * A literal `select`/`include` in `args` also narrows the result type (an explicit
   * `.select()`/`.include()` still wins). Like {@link select}, a call that carries one returns a
   * NEW builder because the type changes; any other call mutates and returns `this`.
   */
  custom<C extends FindManyArgsOf<D>>(args: C): QueryBuilder<D, WithCustom<TArgs, C>> {
    const { where, select, include, ...rest } = args as Record<string, unknown>;
    const hasProjection =
      (select !== undefined && select !== null) || (include !== undefined && include !== null);
    const target = hasProjection ? this.clone() : this;

    target.customArgs = { ...target.customArgs, ...deepStripUndefined(rest) };
    if (select !== undefined && select !== null) {
      target.customSelect = deepStripUndefined(select as Record<string, unknown>);
    }
    if (include !== undefined && include !== null) {
      target.customInclude = deepStripUndefined(include as Record<string, unknown>);
    }
    if (where !== undefined && where !== null) {
      const cleaned = isPlainObject(where) ? deepStripUndefined(where) : where;
      const hasKeys = !isPlainObject(cleaned) || Object.keys(cleaned).length > 0;
      if (hasKeys) {
        target.customWhere = combineAnd([cleaned as object], target.customWhere);
      }
    }
    return target as unknown as QueryBuilder<D, WithCustom<TArgs, C>>;
  }

  /**
   * The fully assembled `findMany` args. Useful for debugging or for the passthrough
   * `prisma.user.findMany(qb.buildArgs())`. In cursor mode `take` is one row more than the page
   * size: that row tells {@link executeWithCursor} whether another page exists.
   */
  buildArgs(): BuiltArgsOf<D, TArgs> {
    return this.compose(this.currentPaging()) as BuiltArgsOf<D, TArgs>;
  }

  /**
   * Executes the query and returns the rows, typed from `.select()`/`.include()`.
   *
   * Tip: for 100% Prisma-native inference you can always run the passthrough
   * `prisma.user.findMany(qb.buildArgs())` — same args, Prisma's own overloads.
   *
   * Throws when cursor pagination is configured: the raw rows would include the one-row
   * over-fetch. Use {@link executeWithCursor}.
   */
  async execute(): Promise<FindResultOf<D, TArgs>> {
    if (this.cursorActive) {
      throw new Error(
        'execute() would return one row more than the page: this builder has cursor pagination ' +
          'configured via cursorPaginate(). Use executeWithCursor() instead.',
      );
    }
    return (await this.callFindMany(this.buildArgs())) as FindResultOf<D, TArgs>;
  }

  /** Executes the query and returns the first row, or `null` when none matched. */
  async first(): Promise<FindRowOf<D, TArgs> | null> {
    const args = this.compose(undefined);
    args.take = 1;
    delete args.skip;
    delete args.cursor;
    const rows = (await this.callFindMany(args)) as unknown[];
    return (rows[0] ?? null) as FindRowOf<D, TArgs> | null;
  }

  /** Like {@link first}, but throws {@link NoResultError} when nothing matched. */
  async firstOrThrow(): Promise<FindRowOf<D, TArgs>> {
    const row = await this.first();
    if (row === null) {
      throw new NoResultError();
    }
    return row;
  }

  /** Counts rows matching the current filters (ignores pagination/projection). */
  async count(): Promise<number> {
    return this.callCount(this.buildWhere());
  }

  /**
   * Executes the query and returns the rows plus offset pagination metadata.
   * When no pagination was configured, defaults to page 1, limit 10 so `meta`
   * always describes the data actually returned - without changing the builder.
   * `count` and `findMany` run in parallel.
   *
   * Pass `{ includeTotal: false }` to skip the `COUNT` query entirely — `meta`
   * then carries `total: null` / `totalPage: null`.
   *
   * Throws when cursor pagination is configured — offset meta cannot describe a
   * seek query, and the cursor over-fetch row would leak into `data`.
   * Use {@link executeWithCursor} instead. Also throws when `distinct` is set and a total is
   * requested: Prisma's `count` cannot apply `distinct`, so the total would be too high.
   */
  async executeWithMeta(): Promise<{ meta: PaginationMeta; data: FindResultOf<D, TArgs> }>;
  async executeWithMeta<O extends { includeTotal?: boolean }>(
    opts: O,
  ): Promise<{ meta: MetaOf<O>; data: FindResultOf<D, TArgs> }>;
  async executeWithMeta(opts?: {
    includeTotal?: boolean;
  }): Promise<{ meta: PaginationMeta | PaginationMetaNoTotal; data: FindResultOf<D, TArgs> }> {
    if (this.cursorActive) {
      throw new Error(
        'executeWithMeta() is offset-mode only: this builder has cursor pagination ' +
          'configured via cursorPaginate(). Use executeWithCursor() instead.',
      );
    }
    const { distinct } = this.customArgs;
    const hasDistinct = Array.isArray(distinct) ? distinct.length > 0 : Boolean(distinct);
    if (hasDistinct && opts?.includeTotal !== false) {
      throw new Error(
        'executeWithMeta() cannot report a correct total for a distinct query: count() ignores ' +
          'distinct. Pass { includeTotal: false }, or run execute() and count the groups yourself.',
      );
    }
    const page = this.page ?? 1;
    const limit = this.limit ?? DEFAULT_PAGE_SIZE;
    // Fail before the COUNT goes out (strictNumbers + skip cap).
    this.assertSkipCap(page, limit);
    const offset = toOffsetArgs(page, limit);
    const args = this.compose({ kind: 'offset', page, limit });

    if (opts?.includeTotal === false) {
      const data = (await this.callFindMany(args)) as FindResultOf<D, TArgs>;
      return {
        meta: { page: offset.page, limit: offset.limit, total: null, totalPage: null },
        data,
      };
    }

    const [total, data] = await Promise.all([
      this.callCount(this.buildWhere()),
      this.callFindMany(args) as Promise<FindResultOf<D, TArgs>>,
    ]);
    return { meta: buildPaginationMeta(total, offset.page, offset.limit), data };
  }

  /**
   * Executes a cursor-paginated query (see {@link cursorPaginate}) and returns
   * the page rows plus `next`/`prev` cursors. Rows are always returned in the
   * configured sort order, regardless of pagination `direction`. Without a
   * prior `cursorPaginate()` call it starts at the first page, using the
   * `paginate()` limit when one was set (default 10) - the builder is not modified.
   *
   * Throws when a `.select()` projection drops `cursorField` — the page cursors
   * are derived from that field and would come out as `undefined`.
   */
  async executeWithCursor(): Promise<{ meta: CursorMeta; data: FindResultOf<D, TArgs> }> {
    const paging = this.cursorPaging();
    this.assertCursorFieldProjected(paging.field);
    const hadCursor = paging.cursor !== undefined;
    const mainArgs = this.compose(paging);

    // Strict mode spends one extra 1-row probe query to make the optimistic opposite edge exact.
    // The page starts right after (or before) the cursor row, so the opposite page exists when any
    // row lies AT or beyond the cursor: the probe seeks from the cursor away from the page and does
    // not skip the cursor row itself. It is the main query with the seek replaced, so it inherits
    // `where`, `orderBy` and `distinct` from every source, fetches only the cursor field and runs
    // in parallel.
    let probeArgs: Record<string, unknown> | undefined;
    if (paging.strict && hadCursor) {
      probeArgs = {
        ...mainArgs,
        take: paging.direction === 'forward' ? -1 : 1,
        cursor: { [paging.field]: paging.cursor },
        select: { [paging.field]: true },
      };
      delete probeArgs.skip;
      delete probeArgs.include;
      delete probeArgs.omit;
    }

    const [rows, probe] = await Promise.all([
      this.callFindMany(mainArgs) as Promise<Record<string, unknown>[]>,
      probeArgs ? (this.callFindMany(probeArgs) as Promise<unknown[]>) : undefined,
    ]);

    let exactFlags: ExactCursorFlags | undefined;
    if (probe) {
      const hasEdgeRow = probe.length > 0;
      exactFlags =
        paging.direction === 'forward' ? { hasPrevPage: hasEdgeRow } : { hasNextPage: hasEdgeRow };
    }

    const { data, meta } = buildCursorPage(rows, {
      limit: paging.limit ?? DEFAULT_PAGE_SIZE,
      direction: paging.direction,
      cursorField: paging.field,
      hadCursor,
      exactFlags,
    });

    return { meta, data: data as unknown as FindResultOf<D, TArgs> };
  }

  /** The pagination the builder is configured for, if any (state is read, never written). */
  private currentPaging(): Paging | undefined {
    if (this.cursorActive) {
      return this.cursorPaging();
    }
    if (this.limit !== undefined) {
      return { kind: 'offset', page: this.page ?? 1, limit: this.limit };
    }
    return undefined;
  }

  /**
   * Cursor settings. Without `cursorPaginate()` this is the first page with defaults; the
   * `paginate()` limit is honoured as the page size when no cursor limit was given.
   */
  private cursorPaging(): CursorPaging {
    return {
      kind: 'cursor',
      cursor: this.cursorActive ? this.cursor : undefined,
      limit: this.cursorLimit ?? this.limit,
      direction: this.cursorActive ? this.cursorDirection : 'forward',
      field: this.cursorActive ? this.cursorField : 'id',
      strict: this.cursorActive ? this.cursorStrict : false,
    };
  }

  /** Folds the builder state plus an explicit paging plan into `findMany` args (fresh object). */
  private compose(paging: Paging | undefined): Record<string, unknown> {
    const args: Record<string, unknown> = { ...this.customArgs };

    const where = this.buildWhere();
    if (where) {
      args.where = where;
    }
    if (this.orderByArg) {
      args.orderBy = this.orderByArg;
    }
    const projection = this.resolveProjection();
    if (projection.select) {
      delete args.omit; // Prisma rejects `omit` next to `select`.
    }
    Object.assign(args, projection);

    if (paging?.kind === 'cursor') {
      // Cursor mode owns cursor/skip/take: raw `custom()` leftovers must not leak in.
      delete args.cursor;
      delete args.skip;
      const cursorArgs = toCursorArgs({
        cursor: paging.cursor,
        limit: paging.limit,
        direction: paging.direction,
        cursorField: paging.field,
      });
      args.take = cursorArgs.take;
      if (args.orderBy) {
        args.orderBy = withTieBreaker(args.orderBy, paging.field);
      }
      if (cursorArgs.cursor) {
        args.cursor = cursorArgs.cursor;
      }
      if (cursorArgs.skip !== undefined) {
        args.skip = cursorArgs.skip;
      }
    } else if (paging?.kind === 'offset') {
      // Offset mode owns skip/take; a raw `custom({ cursor })` must not seek on top of them.
      delete args.cursor;
      this.assertSkipCap(paging.page, paging.limit);
      const offset = toOffsetArgs(paging.page, paging.limit);
      args.take = offset.take;
      args.skip = offset.skip;
    }

    return args;
  }

  private callFindMany(args: object): Promise<unknown> {
    const findMany = this.delegate.findMany as unknown as (args: object) => Promise<unknown>;
    return findMany.call(this.delegate, args);
  }

  private callCount(where: object | undefined): Promise<number> {
    const count = this.delegate.count as unknown as (args: object) => Promise<number>;
    return count.call(this.delegate, where ? { where } : {});
  }

  /** strictNumbers: out-of-range limits throw instead of clamping. */
  private assertLimit(limit: PageNumberInput): void {
    if (!this.strictNumbers || limit === undefined || limit === null) {
      return;
    }
    const n = toNumber(limit);
    if (!Number.isInteger(n) || n < 1 || n > MAX_PAGE_SIZE) {
      throw new QueryInputError(
        'limit',
        `strictNumbers: limit ${String(limit)} is not a whole number in [1, ${MAX_PAGE_SIZE}].`,
      );
    }
  }

  private assertPage(page: PageNumberInput): void {
    if (!this.strictNumbers || page === undefined || page === null) {
      return;
    }
    const n = toNumber(page);
    if (!Number.isInteger(n) || n < 1) {
      throw new QueryInputError(
        'page',
        `strictNumbers: page ${String(page)} must be a whole number >= 1.`,
      );
    }
  }

  /** strictNumbers: a computed skip beyond MAX_SKIP throws. */
  private assertSkipCap(page: number | string, limit: number | string): void {
    if (!this.strictNumbers) {
      return;
    }
    const skip = (clampPage(page) - 1) * clampLimit(limit);
    if (skip > MAX_SKIP) {
      throw new QueryInputError(
        'page',
        `strictNumbers: computed skip ${String(skip)} exceeds the ${String(MAX_SKIP)} cap — ` +
          'use cursor pagination for deep pages.',
      );
    }
  }

  /** A projection without the cursor field would derive cursors from `undefined`. */
  private assertCursorFieldProjected(field: string): void {
    const projection = this.resolveProjection();
    const select = projection.select as Record<string, unknown> | undefined;
    const omit = (projection.omit ?? (select ? undefined : this.customArgs.omit)) as
      Record<string, unknown> | undefined;
    if ((select && !select[field]) || omit?.[field] === true) {
      throw new Error(
        `executeWithCursor(): the projection drops cursorField "${field}", so page ` +
          'cursors would be built from undefined. Keep the field in .select() (or out of .omit()) or remove the projection.',
      );
    }
  }

  /**
   * The one projection that reaches Prisma. Precedence, independent of call order: explicit
   * `.select()` > explicit `.include()`/`.omit()` (which combine) > a `select` from
   * `custom()`/`initialArgs`, then an `include` from the same sources. `select` is never sent
   * next to `include` or `omit`: Prisma rejects that.
   */
  private resolveProjection(): { select?: object; include?: object; omit?: object } {
    const isExplicit = this.includeArg !== undefined || this.omitArg !== undefined;
    const select = this.selectArg ?? (isExplicit ? undefined : this.customSelect);
    if (select) {
      return { select };
    }
    const include = this.includeArg ?? this.customInclude;
    return {
      ...(include && { include }),
      ...(this.omitArg && { omit: this.omitArg }),
    };
  }

  private buildWhere(): object | undefined {
    return combineAnd(this.andConditions, this.customWhere);
  }
}
