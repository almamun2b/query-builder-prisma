import { QueryBuilder } from 'query-builder-prisma';
import { prisma } from './prisma';

// #region select
/** The result type holds exactly the selected fields. */
export async function contacts() {
  const rows = await new QueryBuilder(prisma.user)
    .select({ id: true, email: true, profile: { select: { city: true } } })
    .execute();
  // rows: { id: number; email: string; profile: { city: string } | null }[]
  return rows.map((user) => ({ label: `${user.email} (${user.profile?.city ?? 'unknown'})` }));
}
// #endregion select

// #region include
/** The whole user, plus the latest three published posts and a count of all of them. */
export async function userPage(id: number) {
  const user = await new QueryBuilder(prisma.user)
    .filter({ id })
    .include({
      posts: { where: { status: 'PUBLISHED' }, orderBy: { publishedAt: 'desc' }, take: 3 },
      _count: { select: { posts: true } },
    })
    .firstOrThrow(); // NoResultError when there is no such user
  return { email: user.email, latest: user.posts.map((p) => p.title), total: user._count.posts };
}
// #endregion include

// #region omit
/** Everything except secrets (Prisma 6.2 and later). Combines with include(). */
export function safeUsers() {
  return new QueryBuilder(prisma.user)
    .omit({ passwordHash: true })
    .include({ profile: true })
    .execute();
}
// #endregion omit

// #region dto
/** Name the row type of a query once and use it everywhere. */
export const userListQuery = () =>
  new QueryBuilder(prisma.user).select({ id: true, email: true, role: true });
export type UserListItem = Awaited<ReturnType<ReturnType<typeof userListQuery>['execute']>>[number];

export const toOption = (user: UserListItem) => ({ value: user.id, label: user.email });
// #endregion dto

// #region passthrough
/** Any other Prisma call can use the assembled arguments. */
export function passthrough() {
  const args = new QueryBuilder(prisma.user, { dialect: 'postgresql' })
    .search({ searchText: 'ada', fields: ['email'] })
    .paginate({ page: 1, limit: 5 })
    .buildArgs();
  return prisma.user.findMany(args); // Prisma's own result type
}
// #endregion passthrough
