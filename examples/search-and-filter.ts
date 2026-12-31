import { QueryBuilder, QueryInputError } from 'query-builder-prisma';
import { prisma, type Role, type UserStatus } from './prisma';

// #region optional-params
/** GET /users?q=&role=&status= - every parameter is optional. */
export function listUsers(query: { q?: string; role?: Role; status?: UserStatus }) {
  return new QueryBuilder(prisma.user, { dialect: 'postgresql' })
    .search({ searchText: query.q, fields: ['email', 'name'] })
    .filter({ role: query.role, status: query.status }) // undefined adds no condition
    .execute();
}
// #endregion optional-params

// #region relation-search
/** A dot path searches a to-one relation in the same OR. */
export function searchPeople(text: string) {
  return new QueryBuilder(prisma.user, { dialect: 'postgresql' })
    .search({ searchText: text, fields: ['name', 'profile.bio', 'profile.city'] })
    .execute();
}
// #endregion relation-search

// #region every-word
/** Every word must match somewhere: one search() per word, AND-ed together. */
export function searchEveryWord(text: string) {
  const query = new QueryBuilder(prisma.user, { dialect: 'postgresql' });
  for (const word of text.split(/\s+/).slice(0, 5)) {
    query.search({ searchText: word, fields: ['name', 'email', 'profile.city'] });
  }
  return query.execute();
}
// #endregion every-word

// #region date-range
/** ?from=2026-01-03&to=2026-01-05 - both days included, either one optional. */
export function usersCreatedBetween(from?: string, to?: string) {
  return new QueryBuilder(prisma.user)
    .range({
      createdAt: {
        from: from ? new Date(`${from}T00:00:00.000Z`) : undefined,
        to: to ? new Date(`${to}T23:59:59.999Z`) : undefined,
      },
    })
    .execute();
}
// #endregion date-range

// #region number-range
/** A dot path reaches a column of a to-one relation. */
export function influencers(minFollowers: number) {
  return new QueryBuilder(prisma.user)
    .range({ 'profile.followers': { from: minFollowers } })
    .execute();
}
// #endregion number-range

// #region operators
/** filter() takes every Prisma operator, not only equality. */
export function staffOutsideExampleDomain() {
  return new QueryBuilder(prisma.user)
    .filter({
      role: { in: ['ADMIN', 'EDITOR'] },
      email: { not: 'root@example.com' },
      deletedAt: null,
    })
    .execute();
}
// #endregion operators

// #region to-many
/** Filtering by a list relation: use where() with some, every or none. */
export function authorsWithPopularPosts(minViews: number) {
  return new QueryBuilder(prisma.user)
    .where({ posts: { some: { status: 'PUBLISHED', views: { gte: minViews } } } })
    .execute();
}
// #endregion to-many

// #region or-not
/** where() takes any Prisma condition and is AND-ed with the rest. */
export function needsAttention() {
  return new QueryBuilder(prisma.user)
    .filter({ deletedAt: null })
    .where({
      OR: [{ status: 'SUSPENDED' }, { name: null }],
      NOT: { role: 'ADMIN' },
    })
    .execute();
}
// #endregion or-not

// #region multi-value
const ROLES: readonly Role[] = ['ADMIN', 'EDITOR', 'MEMBER'];

/** ?role=ADMIN,EDITOR - a list in one parameter. */
export function usersByRoles(csv?: string) {
  const roles = csv?.split(',').map((value) => {
    const role = ROLES.find((known) => known === value);
    if (!role) throw new QueryInputError('role', `Unknown role "${value}".`);
    return role;
  });
  return new QueryBuilder(prisma.user).filter({ role: roles && { in: roles } }).execute();
}
// #endregion multi-value
