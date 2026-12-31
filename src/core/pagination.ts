/**
 * Offset ("skip/take") and cursor ("seek") pagination math — pure functions,
 * fully unit-testable without any database.
 */
import type {
  CursorDirection,
  CursorMeta,
  CursorType,
  CursorValue,
  PaginationMeta,
} from '../types/public';
import { isPlainObject } from './conditions';
import { QueryInputError } from './errors';

/** Page size used when none is given. */
export const DEFAULT_PAGE_SIZE = 10;
/** Largest page size: a bigger `limit` is clamped to it (or throws under `strictNumbers`). */
export const MAX_PAGE_SIZE = 1000;
/** Upper bound for offset `skip` so deep pages cannot hit the DB unbounded (beyond it: empty page). */
export const MAX_SKIP = 100_000;

/**
 * Numeric strings (`'2'`, as read straight from a query string) are accepted as numbers; blank or
 * non-numeric strings become `NaN`. Everything else is returned unchanged.
 */
export function toNumber(value: number | string): number {
  if (typeof value === 'string') {
    return value.trim() === '' ? Number.NaN : Number(value);
  }
  return value;
}

/** Clamp a page size to `[1, MAX_PAGE_SIZE]`; non-finite input gets the default. */
export function clampLimit(limit: number | string): number {
  const n = toNumber(limit);
  if (!Number.isFinite(n)) {
    return DEFAULT_PAGE_SIZE;
  }
  return Math.min(Math.max(1, Math.floor(n)), MAX_PAGE_SIZE);
}

/** Clamp a 1-based page number; `0`, negatives and NaN all become page 1. */
export function clampPage(page: number | string): number {
  const n = toNumber(page);
  if (!Number.isFinite(n)) {
    return 1;
  }
  return Math.max(1, Math.floor(n));
}

/**
 * `skip`/`take` for a 1-based page + page size (both clamped). Pages whose `skip` would pass
 * {@link MAX_SKIP} are not served as some other page: they get `take: 0` (an empty page) and
 * `page` stays the requested one, so the result never claims rows it does not hold.
 */
export function toOffsetArgs(
  page: number | string,
  limit: number | string,
): { take: number; skip: number; page: number; limit: number } {
  const safePage = clampPage(page);
  const safeLimit = clampLimit(limit);
  const skip = (safePage - 1) * safeLimit;
  if (skip > MAX_SKIP) {
    return { take: 0, skip: MAX_SKIP, page: safePage, limit: safeLimit };
  }
  return { take: safeLimit, skip, page: safePage, limit: safeLimit };
}

/** Offset pagination metadata for a known `total`. */
export function buildPaginationMeta(
  total: number,
  page: number | string,
  limit: number | string,
): PaginationMeta {
  const safeLimit = clampLimit(limit);
  const safePage = clampPage(page);
  return {
    page: safePage,
    limit: safeLimit,
    total,
    totalPage: Math.ceil(total / safeLimit),
  };
}

/**
 * Serialize one cursor value. Dates become ISO-8601 strings so cursors are
 * round-trippable and locale/TZ-independent; everything else uses
 * plain string coercion.
 */
export function serializeCursorValue(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

/**
 * Convert an incoming cursor to the type of the cursor field (see {@link CursorType}).
 * `'string'` leaves the value untouched; an unconvertible value throws a message naming it,
 * before any query is sent.
 */
export function coerceCursor(
  value: CursorValue | null | undefined,
  type: CursorType,
): CursorValue | undefined {
  // `null` (a last page's `nextCursor`) and `''` (`?cursor=`) mean "no cursor": the first page.
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (type === 'string') {
    return value;
  }
  const bad = (): never => {
    throw new QueryInputError(
      'cursor',
      `cursorPaginate(): cursor ${describeCursor(value)} is not a valid ${type} (cursorType: '${type}').`,
    );
  };
  if (type === 'number') {
    const n =
      typeof value === 'string' ? (value.trim() === '' ? Number.NaN : Number(value)) : value;
    return typeof n === 'number' && Number.isFinite(n) ? n : bad();
  }
  if (type === 'bigint') {
    if (typeof value === 'bigint') {
      return value;
    }
    if (typeof value === 'number') {
      return Number.isInteger(value) ? BigInt(value) : bad();
    }
    if (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value)) {
      return BigInt(value.trim());
    }
    return bad();
  }
  if (typeof value === 'bigint') {
    return bad();
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? bad() : date;
}

function describeCursor(value: unknown): string {
  return typeof value === 'string' ? `"${value}"` : String(value);
}

/**
 * The page cursor of one edge row. A missing/`null` field or an Invalid Date cannot make a usable
 * cursor (it would otherwise become the literal string `"undefined"`/`"null"` or a bare
 * `RangeError`), so they fail with a message that names the field.
 */
export function cursorValueOf(row: Record<string, unknown>, field: string): string {
  const value = row[field];
  if (value === undefined || value === null) {
    throw new Error(
      `executeWithCursor(): cursorField "${field}" is ${value === null ? 'null' : 'missing'} ` +
        'on a returned row, so a page cursor cannot be built. Use a unique, non-null column ' +
        'that is part of the result.',
    );
  }
  if (value instanceof Date && Number.isNaN(value.getTime())) {
    throw new Error(
      `executeWithCursor(): cursorField "${field}" holds an Invalid Date, so a page cursor ` +
        'cannot be built.',
    );
  }
  return serializeCursorValue(value);
}

/** The sort direction an `orderBy` entry ends in (`asc` when it cannot be told). */
function directionOf(entry: unknown): 'asc' | 'desc' {
  let current = entry;
  while (isPlainObject(current)) {
    // `{ sort, nulls }` and `_relevance: { fields, search, sort }` name their direction.
    current = current.sort ?? Object.values(current).at(-1);
  }
  return current === 'desc' ? 'desc' : 'asc';
}

/**
 * Append `cursorField` to a sort that does not contain it. A cursor marks one position only when
 * the order is total. Sorting by `createdAt` alone leaves ties, and then Prisma (verified on
 * 5, 6 and 7) selects `createdAt <= cursor` WITHOUT a limit, loads every remaining row into memory,
 * and - because the database may order ties differently per query - skips and repeats rows.
 *
 * The direction follows the last sort key, so one composite index serves the query. No sort at all
 * is left alone: Prisma then orders by the primary key.
 */
export function withTieBreaker(orderBy: unknown, cursorField: string): unknown {
  const entries = (Array.isArray(orderBy) ? orderBy : [orderBy]).filter(
    (entry) => isPlainObject(entry) && Object.keys(entry).length > 0,
  ) as Record<string, unknown>[];
  if (entries.length === 0 || entries.some((entry) => Object.hasOwn(entry, cursorField))) {
    return orderBy;
  }
  return [...entries, { [cursorField]: directionOf(entries.at(-1)) }];
}

/** Everything needed to turn cursor options into `findMany` args. */
export interface CursorPlan {
  cursor?: CursorValue | undefined;
  limit?: number | string | undefined;
  direction?: CursorDirection;
  cursorField: string;
}

/**
 * `take`/`cursor`/`skip` for seek pagination:
 * - over-fetches one row (`±(limit + 1)`) to detect the next/previous page,
 * - negative `take` walks backwards,
 * - `skip: 1` excludes the cursor row itself.
 * The cursor value is passed through raw — Prisma accepts strings, numbers
 * and Dates for the cursor field.
 */
export function toCursorArgs(plan: CursorPlan): {
  take: number;
  cursor?: Record<string, unknown>;
  skip?: number;
} {
  const sign = plan.direction === 'backward' ? -1 : 1;
  const take = sign * (clampLimit(plan.limit ?? DEFAULT_PAGE_SIZE) + 1);
  if (plan.cursor === undefined) {
    return { take };
  }
  return {
    take,
    cursor: { [plan.cursorField]: plan.cursor },
    skip: 1,
  };
}

/** Exact edge flags from a strict-mode probe query. */
export interface ExactCursorFlags {
  hasNextPage?: boolean | undefined;
  hasPrevPage?: boolean | undefined;
}

/** Inputs for interpreting an over-fetched cursor page. */
export interface CursorPageInfo {
  limit: number | string;
  direction: CursorDirection;
  cursorField: string;
  /** Whether a cursor was supplied (i.e. this is not the first page). */
  hadCursor: boolean;
  /**
   * Probe-derived flags (strict mode); each entry replaces the optimistic
   * approximation for that edge.
   */
  exactFlags?: ExactCursorFlags | undefined;
}

/**
 * Slice an over-fetched result set into the page + cursor metadata. `rows` are in the
 * configured sort order (as Prisma returns them for both directions) and so is `data`.
 */
export function buildCursorPage<T extends Record<string, unknown>>(
  rows: T[],
  info: CursorPageInfo,
): { data: T[]; meta: CursorMeta } {
  const { limit, direction, cursorField, hadCursor, exactFlags } = info;
  const safeLimit = clampLimit(limit);

  // Prisma returns rows in `orderBy` order for BOTH directions (verified against a real
  // client): a forward over-fetch row is the LAST one, a backward (negative-take)
  // over-fetch row is the FIRST one - the farthest from the cursor. No reversing needed.
  const hasExtra = rows.length > safeLimit;
  const ordered = !hasExtra
    ? rows
    : direction === 'backward'
      ? rows.slice(rows.length - safeLimit)
      : rows.slice(0, safeLimit);

  const hasRows = rows.length > 0;
  const hasNextPage =
    exactFlags?.hasNextPage ?? (direction === 'forward' ? hasExtra : hadCursor && hasRows);
  const hasPrevPage =
    exactFlags?.hasPrevPage ?? (direction === 'backward' ? hasExtra : hadCursor && hasRows);

  const first = ordered[0];
  const last = ordered[ordered.length - 1];

  return {
    data: ordered,
    meta: {
      limit: safeLimit,
      nextCursor: hasNextPage && last !== undefined ? cursorValueOf(last, cursorField) : null,
      prevCursor: hasPrevPage && first !== undefined ? cursorValueOf(first, cursorField) : null,
      hasNextPage,
      hasPrevPage,
    },
  };
}
