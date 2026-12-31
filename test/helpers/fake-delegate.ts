import type { PrismaModelDelegate } from '../../src/types/delegate';

/**
 * A hand-written fake delegate. Deliberately contains NO Prisma code - if this
 * satisfies the builder, any real Prisma delegate (any version) will too.
 */
export interface FakeRow {
  id: string | number | bigint;
  email: string;
  status: string;
  createdAt?: Date;
}

export interface FakeFindArgs {
  where?: Record<string, unknown>;
  select?: Record<string, boolean | object>;
  include?: Record<string, boolean | object>;
  omit?: Record<string, boolean>;
  orderBy?: Record<string, 'asc' | 'desc'> | Record<string, 'asc' | 'desc'>[];
  skip?: number;
  take?: number;
  cursor?: Record<string, unknown>;
  distinct?: string[];
}

export interface RecordedArgs {
  findManyArgs?: FakeFindArgs;
  /** Every `findMany` call in order — strict cursor mode issues a probe call. */
  findManyCalls: (FakeFindArgs | undefined)[];
  countArgs?: Record<string, unknown>;
}

/**
 * Build n deterministic fake rows. `idType` picks the id column type: `'string'` (`u0`, `u1`, ...),
 * `'number'` (1..n, like an `Int` autoincrement id) or `'bigint'` (1n..nn).
 */
export function fakeRows(n: number, idType: 'string' | 'number' | 'bigint' = 'string'): FakeRow[] {
  return Array.from({ length: n }, (_, i) => ({
    id: idType === 'string' ? `u${i}` : idType === 'number' ? i + 1 : BigInt(i + 1),
    email: `e${i}@x.dev`,
    status: 'ACTIVE',
  }));
}

/**
 * Cursor-cell match with Prisma's DateTime coercion: ISO strings and Dates are accepted for Date
 * cells (this is what makes serialized cursors round-trippable). Like Prisma's validation, any
 * other cursor whose type does not match the column throws - a string `'5'` for an `Int` column is
 * rejected ("Expected Int, provided String"), it does not silently match.
 */
function matchesCursorCell(row: FakeRow, field: string, value: unknown): boolean {
  const cell: unknown = (row as unknown as Record<string, unknown>)[field];
  if (cell instanceof Date) {
    const wanted = value instanceof Date ? value.toISOString() : String(value);
    return cell.toISOString() === wanted;
  }
  if (typeof cell !== typeof value) {
    throw new Error(
      `Argument \`${field}\`: Invalid value provided. Expected ${typeof cell}, provided ${typeof value}.`,
    );
  }
  return cell === value;
}

/**
 * `filteredOut` lists ids that stop matching the filter: like in SQL, such a row still anchors a
 * cursor but is not part of any result, and `skip` counts only rows that are.
 */
export function createFakeDelegate(
  rows: FakeRow[] = [],
  { filteredOut = [] }: { filteredOut?: readonly unknown[] } = {},
): {
  delegate: {
    findMany: (args?: FakeFindArgs) => Promise<FakeRow[]>;
    count: (args?: Record<string, unknown>) => Promise<number>;
  };
  recorded: RecordedArgs;
} {
  const recorded: RecordedArgs = { findManyCalls: [] };
  const matching = (list: FakeRow[]) => list.filter((row) => !filteredOut.includes(row.id));
  const delegate = {
    findMany: async (args?: FakeFindArgs): Promise<FakeRow[]> => {
      recorded.findManyArgs = args;
      recorded.findManyCalls.push(args);

      const skip = typeof args?.skip === 'number' ? args.skip : 0;
      const take = typeof args?.take === 'number' ? args.take : undefined;

      // Emulate Prisma cursor semantics: the cursor anchors AT the matching
      // row, which is part of the result unless `skip: 1` excludes it; positive take walks forward,
      // negative take walks backward. Verified against a real Prisma client: the
      // rows come back in `orderBy` order (NOT reversed), so the nearest row to the
      // cursor is LAST and the farthest - the over-fetch row - is first.
      const cursorArg = args?.cursor;
      const firstCursor = cursorArg ? Object.entries(cursorArg)[0] : undefined;
      if (firstCursor !== undefined) {
        const [field, value] = firstCursor;
        const anchor = rows.findIndex((row) => matchesCursorCell(row, field, value));
        if (anchor === -1) {
          return [];
        }
        if (take !== undefined && take < 0) {
          const before = matching(rows.slice(0, anchor + 1));
          return before.slice(0, before.length - skip).slice(-Math.abs(take));
        }
        const after = matching(rows.slice(anchor)).slice(skip);
        return take !== undefined ? after.slice(0, take) : after;
      }

      // Emulate Prisma: apply skip, then take; negative take returns the last
      // rows, still in sort order.
      let out = matching(rows);
      if (skip > 0) out = out.slice(skip);
      if (take !== undefined) {
        out = take < 0 ? out.slice(-Math.abs(take)) : out.slice(0, take);
      }
      return out;
    },
    count: async (args?: Record<string, unknown>): Promise<number> => {
      recorded.countArgs = args;
      return matching(rows).length;
    },
  };
  // Prove the fake satisfies the structural contract WITHOUT erasing its
  // rich argument types (the builder derives all types from the concrete type).
  const contract: PrismaModelDelegate = delegate;
  void contract;
  return { delegate, recorded };
}
