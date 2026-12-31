import { NoResultError, QueryBuilder, QueryInputError, type SortOrder } from 'query-builder-prisma';
import { prisma, type Role } from './prisma';

// #region one-of
/** Accept one of the known values. Anything else, `{ not: 'x' }` included, is a 400. */
export function oneOf<T extends string>(param: string, allowed: readonly T[], value: unknown) {
  if (value === undefined || value === '') return undefined;
  const match = allowed.find((item) => item === value);
  if (match === undefined) {
    throw new QueryInputError(param, `${param} must be one of: ${allowed.join(', ')}.`);
  }
  return match;
}
// #endregion one-of

// #region list-endpoint
const ROLES: readonly Role[] = ['ADMIN', 'EDITOR', 'MEMBER'];

/** `query` is untrusted: what a framework parsed from the URL. */
export function listUsers(query: Record<string, unknown>) {
  return new QueryBuilder(prisma.user, { dialect: 'postgresql', strictNumbers: true })
    .search({ searchText: query.q as string | undefined, fields: ['email', 'name'] })
    .filter({ role: oneOf('role', ROLES, query.role) })
    .sortBy({
      sortBy: query.sort as string | undefined,
      sortOrder: query.order as SortOrder | undefined,
      allowed: ['createdAt', 'email', 'name'],
    })
    .paginate({ page: query.page as string, limit: query.limit as string })
    .select({ id: true, email: true, name: true, role: true, createdAt: true }) // no secrets
    .executeWithMeta();
}
// #endregion list-endpoint

// #region to-response
/** One place that turns the package's errors into HTTP answers. */
export function toErrorResponse(error: unknown): { status: number; body: object } {
  if (error instanceof QueryInputError) {
    return { status: 400, body: { error: error.message, param: error.param } };
  }
  if (error instanceof NoResultError) {
    return { status: 404, body: { error: 'Not found' } };
  }
  throw error; // a bug or a database failure: let your 500 handler log it
}
// #endregion to-response
