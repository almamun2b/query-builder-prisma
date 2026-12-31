/**
 * A small in-memory `findMany`/`count` with Prisma's semantics, used by the examples, their tests
 * and the live demo. It is a teaching aid, not a database: it scans every row.
 */
type Row = Record<string, unknown>;
type Args = Record<string, unknown>;

export interface MemoryModel {
  name: string;
  rows: Row[];
  relations: Record<string, MemoryModel>;
  /** Compare text without regard to case, like the default collation of MySQL or SQL Server. */
  caseInsensitive?: boolean;
}

const isObject = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !(value instanceof Date) && !Array.isArray(value);

const asList = <T>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Order of two scalars; `null` sorts last ascending, as on PostgreSQL. */
function compare(a: unknown, b: unknown): number {
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
  if (b === null || b === undefined) return -1;
  const [x, y] = [a, b].map((v) => (v instanceof Date ? v.getTime() : v)) as [string, string];
  return x < y ? -1 : x > y ? 1 : 0;
}

function matchText(
  value: unknown,
  needle: string,
  filter: Row,
  test: 'includes' | 'startsWith' | 'endsWith',
) {
  if (typeof value !== 'string') return false;
  return filter.mode === 'insensitive'
    ? value.toLowerCase()[test](needle.toLowerCase())
    : value[test](needle);
}

function matchField(value: unknown, filter: unknown, caseInsensitive = false): boolean {
  const text = caseInsensitive ? { mode: 'insensitive' } : (filter as Row);
  if (!isObject(filter)) return compare(value, filter) === 0;
  return Object.entries(filter).every(([operator, operand]) => {
    const order = compare(value, operand);
    const comparable = value !== null && value !== undefined;
    switch (operator) {
      case 'equals':
        return order === 0;
      case 'not':
        // SQL: NULL is not "not equal" to a value, so `not: 'x'` leaves NULL rows out.
        return operand === null ? comparable : comparable && !matchField(value, operand);
      case 'in':
        return (operand as unknown[]).some((item) => compare(value, item) === 0);
      case 'notIn':
        return comparable && !(operand as unknown[]).some((item) => compare(value, item) === 0);
      case 'gt':
        return comparable && order > 0;
      case 'gte':
        return comparable && order >= 0;
      case 'lt':
        return comparable && order < 0;
      case 'lte':
        return comparable && order <= 0;
      case 'contains':
        return matchText(value, operand as string, text, 'includes');
      case 'startsWith':
        return matchText(value, operand as string, text, 'startsWith');
      case 'endsWith':
        return matchText(value, operand as string, text, 'endsWith');
      case 'mode':
        return true;
      default:
        throw new Error(`Unknown argument \`${operator}\`.`);
    }
  });
}

function matches(model: MemoryModel, row: Row, where: unknown): boolean {
  return Object.entries((where ?? {}) as Row).every(([key, filter]) => {
    if (filter === undefined) return true;
    if (key === 'AND')
      return asList(filter as Row | Row[]).every((part) => matches(model, row, part));
    if (key === 'OR') return asList(filter).some((part) => matches(model, row, part));
    if (key === 'NOT') return !asList(filter).some((part) => matches(model, row, part));
    const relation = model.relations[key];
    if (!relation) {
      if (!(key in row)) throw new Error(`Unknown argument \`${key}\` on ${model.name}.`);
      return matchField(row[key], filter, model.caseInsensitive);
    }
    const related = row[key];
    if (Array.isArray(related)) {
      const { some, every, none } = filter as { some?: Row; every?: Row; none?: Row };
      const hit = (item: Row, part: Row) => matches(relation, item, part);
      return (
        (!some || related.some((item: Row) => hit(item, some))) &&
        (!every || related.every((item: Row) => hit(item, every))) &&
        (!none || !related.some((item: Row) => hit(item, none)))
      );
    }
    if (filter === null) return related === null;
    return related !== null && matches(relation, related as Row, filter);
  });
}

function compareBy(a: Row | null, b: Row | null, order: Row): number {
  for (const [key, direction] of Object.entries(order)) {
    const [x, y] = [a?.[key], b?.[key]];
    if (isObject(direction)) {
      const result =
        '_count' in direction
          ? compare((x as unknown[]).length, (y as unknown[]).length) *
            (direction._count === 'desc' ? -1 : 1)
          : compareBy(x as Row | null, y as Row | null, direction);
      if (result !== 0) return result;
      continue;
    }
    const result = compare(x, y);
    if (result !== 0) return direction === 'desc' ? -result : result;
  }
  return 0;
}

function project(model: MemoryModel, row: Row, args: Args): Row {
  const { select, include, omit } = args as { select?: Row; include?: Row; omit?: Row };
  if (select && include) {
    throw new Error('Please either use `include` or `select`, but not both at the same time.');
  }
  if (select && omit) {
    throw new Error('Please either use `omit` or `select`, but not both at the same time.');
  }
  const output: Row = {};
  for (const key of Object.keys(row)) {
    if (!model.relations[key] && (select ? select[key] : !omit?.[key])) output[key] = row[key];
  }
  for (const [key, spec] of Object.entries(select ?? include ?? {})) {
    if (!spec) continue;
    if (key === '_count') {
      const names = isObject(spec)
        ? Object.keys(spec.select as Row)
        : Object.keys(model.relations).filter((name) => Array.isArray(row[name]));
      output._count = Object.fromEntries(names.map((n) => [n, (row[n] as unknown[]).length]));
      continue;
    }
    const relation = model.relations[key];
    if (!relation) {
      if (!(key in row)) throw new Error(`Unknown field \`${key}\` on ${model.name}.`);
      continue;
    }
    const nested = isObject(spec) ? spec : {};
    const related = row[key];
    output[key] = Array.isArray(related)
      ? run({ ...relation, rows: related as Row[] }, nested)
      : related && project(relation, related as Row, nested);
  }
  return output;
}

function run(model: MemoryModel, args: Args): Row[] {
  const {
    where,
    orderBy,
    cursor,
    skip = 0,
    take,
    distinct,
  } = args as {
    where?: unknown;
    orderBy?: Row | Row[];
    cursor?: Row;
    skip?: number;
    take?: number;
    distinct?: string | string[];
  };
  const orders = asList(orderBy);
  const sorted = [...model.rows];
  if (orders.length > 0) {
    sorted.sort((a, b) => {
      for (const order of orders) {
        const result = compareBy(a, b, order);
        if (result !== 0) return result;
      }
      return 0;
    });
  }

  let start = 0;
  let end = sorted.length;
  if (cursor) {
    const [field, value] = Object.entries(cursor)[0] ?? ['', undefined];
    const sample = model.rows[0]?.[field];
    if (typeof sample !== typeof value) {
      throw new Error(
        `Argument \`${field}\`: Invalid value provided. Expected ${typeof sample}, provided ${typeof value}.`,
      );
    }
    const position = sorted.findIndex((row) => compare(row[field], value) === 0);
    if (position === -1) return [];
    if (take !== undefined && take < 0) end = position + 1;
    else start = position;
  }

  let rows = sorted.slice(start, end).filter((row) => matches(model, row, where));
  if (distinct) {
    const seen = new Set<string>();
    rows = rows.filter((row) => {
      const key = asList(distinct)
        .map((field) => String(row[field]))
        .join(' ');
      return !seen.has(key) && seen.add(key);
    });
  }
  if (take !== undefined && take < 0) {
    const last = rows.length - skip;
    rows = rows.slice(Math.max(0, last + take), Math.max(0, last));
  } else {
    rows = rows.slice(skip, take === undefined ? undefined : skip + take);
  }
  return rows.map((row) => project(model, row, args));
}

export function createDelegate(
  model: MemoryModel,
  log: (query: { model: string; method: 'findMany' | 'count'; args: Args }) => void,
) {
  return {
    findMany(args: Args = {}) {
      log({ model: model.name, method: 'findMany', args });
      return Promise.resolve().then(() => run(model, args));
    },
    count(args: Args = {}) {
      log({ model: model.name, method: 'count', args });
      return Promise.resolve().then(
        () => model.rows.filter((row) => matches(model, row, args.where)).length,
      );
    },
  };
}
