/**
 * query-builder-prisma
 *
 * Zero-coupling, fluent, fully type-safe query builder for any Prisma model
 * delegate. Works with Prisma Client 5, 6 and 7 (tested in `compat/`) on every
 * database they support. Prisma 8 replaced `findMany`/`count` with a new query API
 * and is not supported. See ARCHITECTURE.md and AGENTS.md.
 */

// Core
export { QueryBuilder } from './core/query-builder';
export type { QueryBuilderOptions } from './core/query-builder';
export { NoResultError, QueryInputError } from './core/errors';
export { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, MAX_SKIP } from './core/pagination';

// Dialects
export {
  configQueryBuilder,
  registerDialect,
  resolveDialect,
  resetDialectConfig,
  setDialectDetector,
} from './dialects/registry';
export { DIALECT_CAPABILITIES } from './dialects/capabilities';
export { detectDialect } from './dialects/detect';
export type { Dialect, DialectCapabilities } from './dialects/capabilities';
export type { ResolvedDialect } from './dialects/registry';

// Structural types (for advanced wiring by consumers)
export type {
  FindManyArgsOf,
  IncludeOf,
  OmitOf,
  OrderByOf,
  OrderKeyOf,
  PrismaModelDelegate,
  RowElementOf,
  RowsOf,
  SelectOf,
  WhereKeyOf,
  WhereOf,
} from './types/delegate';
export type {
  ApplyInclude,
  ApplyOmit,
  ApplyProjection,
  ApplySelect,
  BuiltArgsOf,
  FindResultOf,
  FindRowOf,
  ProjectionArgs,
} from './types/projection';

// Public option/meta types
export type {
  CursorDirection,
  CursorType,
  CursorValue,
  CursorMeta,
  FilterInput,
  PageNumberInput,
  PaginationMeta,
  PaginationMetaNoTotal,
  RangeBound,
  RangeInput,
  SearchFieldOf,
  SortOrder,
} from './types/public';
