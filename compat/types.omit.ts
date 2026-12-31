/** Like types.ts, for `omit`: Prisma 6 and later. */
import { PrismaClient } from '@prisma/client';
import { QueryBuilder } from '../dist/index.js';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Deep<T> = T extends Date | bigint | null | undefined
  ? T
  : T extends readonly (infer E)[]
    ? Deep<E>[]
    : T extends object
      ? { [K in keyof T]: Deep<T[K]> }
      : T;
const same = <A, B>(_: Equal<Deep<A>, Deep<B>>) => _;

declare const prisma: PrismaClient;

export async function omit() {
  const o1 = { email: true } as const;
  const a1 = await new QueryBuilder(prisma.user).omit(o1).execute();
  const b1 = await prisma.user.findMany({ omit: o1 });
  same<typeof a1, typeof b1>(true);

  const i2 = { posts: { omit: { title: true } }, profile: true } as const;
  const a2 = await new QueryBuilder(prisma.user).omit(o1).include(i2).execute();
  const b2 = await prisma.user.findMany({ omit: o1, include: i2 });
  same<typeof a2, typeof b2>(true);
}

/** Fields hidden by the client-wide `omit` option must not be claimed by the result type. */
export async function clientWideOmit(options: { adapter: never }) {
  const client = new PrismaClient({
    ...options,
    omit: { user: { email: true }, post: { title: true } },
  });

  const a1 = await new QueryBuilder(client.user).execute();
  const b1 = await client.user.findMany();
  same<typeof a1, typeof b1>(true);

  const i2 = { posts: true, profile: true } as const;
  const a2 = await new QueryBuilder(client.user).include(i2).execute();
  const b2 = await client.user.findMany({ include: i2 });
  same<typeof a2, typeof b2>(true);

  // Below a list: optional instead of wrongly claimed.
  const a3 = await new QueryBuilder(client.user)
    .include({ posts: { include: { author: true } } })
    .execute();
  same<(typeof a3)[number]['posts'][number]['author']['email'], string | undefined>(true);
}
