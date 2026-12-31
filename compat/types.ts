/**
 * Compiled (never run) against a real generated client: `npm run typecheck` in this folder.
 * Every projection is compared with the type Prisma itself infers for the same arguments.
 */
import { PrismaClient } from '@prisma/client';
import { QueryBuilder } from '../dist/index.js';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/** Resolve every level, so an intersection and its flattened twin compare as equal. */
type Deep<T> = T extends Date | bigint | null | undefined
  ? T
  : T extends readonly (infer E)[]
    ? Deep<E>[]
    : T extends object
      ? { [K in keyof T]: Deep<T[K]> }
      : T;
const same = <A, B>(_: Equal<Deep<A>, Deep<B>>) => _;

declare const prisma: PrismaClient;
interface UserRow {
  id: number;
  email: string;
  name: string | null;
  status: string;
  createdAt: Date;
}
const qb = () => new QueryBuilder(prisma.user);

export async function scalars() {
  const rows = await new QueryBuilder(prisma.user, { dialect: 'postgresql' })
    .search({ searchText: 'a', fields: ['email', 'profile.bio'] })
    .filter({ status: 'ACTIVE', name: undefined })
    .sortBy({ sortBy: 'createdAt', allowed: ['createdAt'] })
    .execute();
  same<typeof rows, UserRow[]>(true);

  const picked = await qb().select({ id: true, name: true }).execute();
  same<typeof picked, { id: number; name: string | null }[]>(true);

  // @ts-expect-error - not a field of the model
  qb().search({ searchText: 'a', fields: ['nope'] });
  // @ts-expect-error - not a field of the model
  qb().select({ nope: true });
}

export async function relations() {
  const s1 = { id: true, posts: { select: { title: true } }, profile: true } as const;
  const a1 = await qb().select(s1).execute();
  const b1 = await prisma.user.findMany({ select: s1 });
  same<typeof a1, typeof b1>(true);

  const i2 = { posts: true, profile: true } as const;
  const a2 = await qb().include(i2).execute();
  const b2 = await prisma.user.findMany({ include: i2 });
  same<typeof a2, typeof b2>(true);

  // `_count: true` counts list relations only; Prisma's own type also claims `profile`.
  const counted = await qb().select({ _count: true }).execute();
  same<typeof counted, { _count: { posts: number } }[]>(true);

  const i3 = {
    posts: { where: { rating: { gte: 3 } }, take: 2 },
    profile: { include: { user: true } },
    _count: { select: { posts: true } },
  } as const;
  const a3 = await qb().include(i3).execute();
  const b3 = await prisma.user.findMany({ include: i3 });
  same<typeof a3, typeof b3>(true);

  const i4 = { posts: { select: { id: true, author: { select: { email: true } } } } } as const;
  const a4 = await qb().include(i4).execute();
  const b4 = await prisma.user.findMany({ include: i4 });
  same<typeof a4, typeof b4>(true);

  // Below a list the client-wide `omit` option is out of sight, so those fields are optional.
  const a5 = await qb()
    .include({ posts: { include: { author: true } } })
    .execute();
  same<(typeof a5)[number]['posts'][number]['author'], Partial<UserRow>>(true);
  same<(typeof a5)[number]['posts'][number]['title'], string>(true);

  const i6 = { author: true } as const;
  const a6 = await new QueryBuilder(prisma.post).custom({ include: i6 }).first();
  const b6 = await prisma.post.findFirst({ include: i6 });
  same<typeof a6, typeof b6>(true);

  // The passthrough gives Prisma's own type for anything.
  const native = await prisma.user.findMany(qb().include(i3).buildArgs());
  same<typeof native, typeof b3>(true);
}

export async function resultExtension() {
  const extended = prisma.$extends({
    result: { user: { label: { needs: { id: true }, compute: (u) => `#${u.id}` } } },
  });
  const spec = { id: true, label: true, posts: { select: { title: true } } } as const;
  const a = await new QueryBuilder(extended.user).select(spec).execute();
  const b = await extended.user.findMany({ select: spec });
  same<typeof a, typeof b>(true);
}
