import { QueryBuilder } from 'query-builder-prisma';
import { prisma } from './prisma';

// #region admin-table
/** GET /admin/users?q=&page=&limit= - numbered pages with a total. */
export function adminTable(query: { q?: string; page?: string; limit?: string }) {
  return new QueryBuilder(prisma.user, { dialect: 'postgresql' })
    .search({ searchText: query.q, fields: ['email', 'name'] })
    .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]) // id settles equal timestamps
    .paginate({ page: query.page, limit: query.limit ?? 20 }) // strings are fine
    .select({ id: true, email: true, role: true, createdAt: true })
    .executeWithMeta();
}
// #endregion admin-table

// #region without-total
/** Previous/next buttons without COUNT: ask for one row more than the page shows. */
export async function quickPage(page: number, size: number) {
  const rows = await new QueryBuilder(prisma.post)
    .orderBy([{ publishedAt: 'desc' }, { id: 'desc' }])
    .custom({ skip: (page - 1) * size, take: size + 1 })
    .execute();
  return { posts: rows.slice(0, size), hasNextPage: rows.length > size };
}
// #endregion without-total

// #region skip-count
/** Large table, total not shown: skip the COUNT query. */
export function postsWithoutTotal(page: number) {
  return new QueryBuilder(prisma.post)
    .orderBy([{ publishedAt: 'desc' }, { id: 'desc' }])
    .paginate({ page, limit: 20 })
    .executeWithMeta({ includeTotal: false }); // meta.total and meta.totalPage are null
}
// #endregion skip-count

// #region dashboard
/** Several figures from one set of filters. clone() keeps the branches independent. */
export async function dashboard(tenantId: string) {
  const base = new QueryBuilder(prisma.user).filter({ tenantId, deletedAt: null });
  const [total, active, admins, latest] = await Promise.all([
    base.count(),
    base.clone().filter({ status: 'ACTIVE' }).count(),
    base.clone().filter({ role: 'ADMIN' }).count(),
    base.clone().sortBy({ sortBy: 'id' }).select({ id: true, email: true }).first(),
  ]);
  return { total, active, admins, latest };
}
// #endregion dashboard
