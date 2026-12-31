import { QueryBuilder } from 'query-builder-prisma';
import { prisma } from './prisma';

// #region soft-delete
/** Every query that starts here leaves deleted rows out. */
export const activeUsers = () =>
  new QueryBuilder(prisma.user, { initialArgs: { where: { deletedAt: null } } });

/** custom({ where }) is AND-ed with the seed. It cannot remove it. */
export const activeAdmins = () =>
  activeUsers()
    .custom({ where: { role: 'ADMIN' } })
    .execute();
// #endregion soft-delete

// #region tenant
/** The tenant comes from the session, never from the request parameters. */
export const usersOf = (session: { tenantId: string }) =>
  new QueryBuilder(prisma.user, {
    dialect: 'postgresql',
    initialArgs: { where: { tenantId: session.tenantId, deletedAt: null } },
  });

export function listTenantUsers(session: { tenantId: string }, query: { q?: string }) {
  return usersOf(session)
    .search({ searchText: query.q, fields: ['email', 'name'] })
    .sortBy({ sortBy: 'id', sortOrder: 'asc' })
    .paginate({ page: 1, limit: 20 })
    .executeWithMeta(); // total counts this tenant only
}
// #endregion tenant

// #region row-level
/** Role-based visibility: add a condition per role to the same list. */
export function visiblePosts(viewer: { id: number; role: 'ADMIN' | 'EDITOR' | 'MEMBER' }) {
  const query = new QueryBuilder(prisma.post);
  if (viewer.role === 'MEMBER') {
    query.where({ OR: [{ status: 'PUBLISHED' }, { authorId: viewer.id }] });
  }
  return query.execute();
}
// #endregion row-level
