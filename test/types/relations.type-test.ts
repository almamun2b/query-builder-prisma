/**
 * Relations read from the delegate's own model description, the way every generated client
 * exposes it. The same shapes are compared with real clients in compat/types.ts.
 */
import { QueryBuilder } from '../../src/index';
import type { Equal, Expect } from './helpers';

interface UserScalars {
  id: number;
  email: string;
  secret: string;
}
interface PostScalars {
  id: string;
  title: string;
}
interface UserPayload {
  objects: { posts: PostPayload[]; profile: ProfilePayload | null };
  scalars: UserScalars;
}
interface PostPayload {
  objects: { author: UserPayload };
  scalars: PostScalars;
}
interface ProfilePayload {
  objects: { user: UserPayload };
  scalars: { id: number; bio: string };
}

type Spec = boolean | { select?: Specs; include?: Specs; omit?: Specs; take?: number };
interface Specs {
  [field: string]: Spec;
}
interface UserArgs {
  where?: { id?: number };
  select?: { id?: boolean; email?: boolean; posts?: Spec; profile?: Spec; _count?: Spec };
  include?: { posts?: Spec; profile?: Spec; _count?: Spec };
}
interface UserDelegate {
  [K: symbol]: { types: { payload: UserPayload } };
  // The client hides `secret` everywhere through its `omit` option.
  findMany: (args?: UserArgs) => Promise<Omit<UserScalars, 'secret'>[]>;
  count: (args?: { where?: { id?: number } }) => Promise<number>;
  findFirstOrThrow: () => {
    posts: () => Promise<PostScalars[]>;
    profile: () => Promise<{ id: number; bio: string } | null>;
  };
}
declare const user: UserDelegate;
type User = Omit<UserScalars, 'secret'>;
type Row<T extends (...args: never[]) => Promise<unknown[]>> = Awaited<ReturnType<T>>[number];

const _selected = () =>
  new QueryBuilder(user)
    .select({ id: true, posts: { select: { title: true } }, profile: true })
    .execute();
type _1 = Expect<
  Equal<
    Row<typeof _selected>,
    { id: number; posts: { title: string }[]; profile: { id: number; bio: string } | null }
  >
>;

const _included = () =>
  new QueryBuilder(user).include({ posts: { take: 3 }, _count: true }).execute();
type _2 = Expect<Equal<Row<typeof _included>['posts'], PostScalars[]>>;
type _3 = Expect<Equal<Row<typeof _included>['_count'], { posts: number }>>;
type _4 = Expect<Equal<Row<typeof _included>['email'], string>>;

const _omitted = () =>
  new QueryBuilder(user).include({ posts: { omit: { title: true } } }).execute();
type _5 = Expect<Equal<Row<typeof _omitted>['posts'], { id: string }[]>>;

// Below a list there is no fluent row, so a field hidden by the client must stay possible: optional.
const _nested = () =>
  new QueryBuilder(user).include({ posts: { include: { author: true } } }).execute();
type Author = Row<typeof _nested>['posts'][number]['author'];
type _6 = Expect<Equal<Author, Partial<UserScalars>>>;

// An explicit select below the list is exact again.
const _nestedSelect = () =>
  new QueryBuilder(user)
    .include({ posts: { include: { author: { select: { email: true } } } } })
    .execute();
type _7 = Expect<Equal<Row<typeof _nestedSelect>['posts'][number]['author'], { email: string }>>;

// A spec in a wide variable may carry any projection: unknown, never a guess.
declare const wide: { posts: Exclude<Spec, boolean> };
const _unknownSpec = () => new QueryBuilder(user).include(wide).execute();
type _8 = Expect<Equal<Row<typeof _unknownSpec>['posts'], unknown[]>>;

// Without a projection the row is untouched.
const _plain = () => new QueryBuilder(user).execute();
type _9 = Expect<Equal<Row<typeof _plain>, User>>;
