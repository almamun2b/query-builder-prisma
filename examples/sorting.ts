import { QueryBuilder, type SortOrder } from 'query-builder-prisma';
import { prisma } from './prisma';

// #region allow-list
const SORTABLE = ['createdAt', 'email', 'name', 'profile.followers'] as const;

/** GET /users?sort=&order= - a field outside the list throws a QueryInputError (answer 400). */
export function sortedUsers(query: { sort?: string; order?: string }) {
  return new QueryBuilder(prisma.user)
    .sortBy({
      sortBy: query.sort ?? 'createdAt',
      sortOrder: query.order as SortOrder | undefined, // checked at runtime too
      allowed: SORTABLE,
    })
    .execute();
}
// #endregion allow-list

// #region multi-key
/** Several keys: orderBy() takes the full Prisma shape. */
export function usersByRoleThenName() {
  return new QueryBuilder(prisma.user)
    .orderBy([{ role: 'asc' }, { name: 'asc' }, { id: 'asc' }])
    .execute();
}
// #endregion multi-key

// #region relation-count
/** Most active authors first. */
export function topAuthors(limit: number) {
  return new QueryBuilder(prisma.user)
    .orderBy([{ posts: { _count: 'desc' } }, { id: 'asc' }])
    .paginate({ limit })
    .execute();
}
// #endregion relation-count

// #region sort-param
/** ?sort=-views,title - the JSON:API style, minus for descending. */
export function sortedPosts(sort = '-publishedAt') {
  const keys = ['views', 'title', 'publishedAt'] as const;
  const order = sort.split(',').flatMap((part) => {
    const field = keys.find((key) => key === part.replace(/^-/, ''));
    return field ? [{ [field]: part.startsWith('-') ? 'desc' : 'asc' } as const] : [];
  });
  return new QueryBuilder(prisma.post).orderBy([...order, { id: 'asc' }]).execute();
}
// #endregion sort-param
