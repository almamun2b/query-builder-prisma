/**
 * Stands in for your generated Prisma client, so the examples can be type-checked and run without
 * a database. In your app this file is `export const prisma = new PrismaClient()`.
 *
 * The data lives in memory. The query semantics that matter to the examples follow Prisma: filters,
 * relations, `select`/`include`/`omit`, multi-key sorting and cursors.
 */
import { createDelegate, type MemoryModel } from './memory-client';

export type Role = 'ADMIN' | 'EDITOR' | 'MEMBER';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';
export type PostStatus = 'DRAFT' | 'PUBLISHED';

export interface User {
  id: number;
  email: string;
  name: string | null;
  role: Role;
  status: UserStatus;
  tenantId: string;
  passwordHash: string;
  createdAt: Date;
  deletedAt: Date | null;
}
export interface Profile {
  id: number;
  bio: string;
  city: string;
  followers: number;
}
export interface Post {
  id: string;
  title: string;
  status: PostStatus;
  views: number;
  publishedAt: Date;
  authorId: number;
}
export interface AuditEvent {
  id: bigint;
  at: Date;
  action: string;
}

type Sort = 'asc' | 'desc';
type Flags<T> = { [K in keyof T]?: boolean };
type Operators<T> = {
  equals?: T | null;
  not?: T | null;
  in?: readonly T[];
  notIn?: readonly T[];
  gt?: T;
  gte?: T;
  lt?: T;
  lte?: T;
};
type TextOperators = Operators<string> & {
  contains?: string;
  startsWith?: string;
  endsWith?: string;
  mode?: 'default' | 'insensitive';
};
type FieldFilter<T> = [T] extends [string]
  ? T | (string extends T ? TextOperators : Operators<T>)
  : [T] extends [string | null]
    ? T | TextOperators
    : T | Operators<NonNullable<T>>;
type Where<Fields, Relations> = { [K in keyof Fields]?: FieldFilter<Fields[K]> } & Relations & {
    AND?: Where<Fields, Relations> | readonly Where<Fields, Relations>[];
    OR?: readonly Where<Fields, Relations>[];
    NOT?: Where<Fields, Relations> | readonly Where<Fields, Relations>[];
  };
interface ListFilter<W> {
  some?: W;
  every?: W;
  none?: W;
}

export type UserWhere = Where<
  User,
  { profile?: ProfileWhere | null; posts?: ListFilter<PostWhere> }
>;
export type ProfileWhere = Where<Profile, { user?: UserWhere }>;
export type PostWhere = Where<Post, { author?: UserWhere }>;
type EventWhere = Where<AuditEvent, object>;

type UserOrder = { [K in keyof User]?: Sort } & {
  profile?: ProfileOrder;
  posts?: { _count?: Sort };
};
type ProfileOrder = { [K in keyof Profile]?: Sort } & { user?: UserOrder };
type PostOrder = { [K in keyof Post]?: Sort } & { author?: UserOrder };

interface PageArgs {
  skip?: number;
  take?: number;
}
type Nested<Fields, Relations, W, O> =
  | boolean
  | ({
      select?: Flags<Fields> & Relations;
      include?: Relations;
      omit?: Flags<Fields>;
      where?: W;
      orderBy?: O | readonly O[];
    } & PageArgs);
type Count<Lists extends string> = boolean | { select: { [K in Lists]?: boolean } };

interface UserRelations {
  profile?: Nested<Profile, ProfileRelations, ProfileWhere, ProfileOrder>;
  posts?: Nested<Post, PostRelations, PostWhere, PostOrder>;
  _count?: Count<'posts'>;
}
interface ProfileRelations {
  user?: Nested<User, UserRelations, UserWhere, UserOrder>;
}
interface PostRelations {
  author?: Nested<User, UserRelations, UserWhere, UserOrder>;
}

interface FindMany<Fields, Relations, W, O, Cursor> extends PageArgs {
  where?: W;
  orderBy?: O | readonly O[];
  cursor?: Cursor;
  distinct?: keyof Fields | readonly (keyof Fields)[];
  select?: Flags<Fields> & Relations;
  include?: Relations;
  omit?: Flags<Fields>;
}

/** The model description a generated delegate carries; relation types are read from it. */
interface UserPayload {
  scalars: User;
  objects: { profile: ProfilePayload | null; posts: PostPayload[] };
}
interface ProfilePayload {
  scalars: Profile;
  objects: { user: UserPayload };
}
interface PostPayload {
  scalars: Post;
  objects: { author: UserPayload };
}

interface Delegate<Args extends { where?: unknown }, Fields, P, Fluent> {
  [K: symbol]: { types: { payload: P } };
  findMany<T extends Args>(args?: T): Promise<Fields[]>;
  count(args?: { where?: Args['where'] }): Promise<number>;
  findFirstOrThrow<T extends Args>(args?: T): Fluent;
}

export interface ExampleClient {
  user: Delegate<
    FindMany<User, UserRelations, UserWhere, UserOrder, { id?: number; email?: string }>,
    User,
    UserPayload,
    { profile(): Promise<Profile | null>; posts(): Promise<Post[]> }
  >;
  post: Delegate<
    FindMany<Post, PostRelations, PostWhere, PostOrder, { id?: string }>,
    Post,
    PostPayload,
    { author(): Promise<User> }
  >;
  auditEvent: Delegate<
    FindMany<
      AuditEvent,
      object,
      EventWhere,
      { [K in keyof AuditEvent]?: Sort },
      { id?: bigint; at?: Date }
    >,
    AuditEvent,
    { scalars: AuditEvent; objects: object },
    object
  >;
}

const FIRST = ['Ada', 'Grace', 'Linus', 'Margaret', 'Alan', 'Barbara', 'Ken', 'Radia', 'Dennis'];
const LAST = ['Lovelace', 'Hopper', 'Torvalds', 'Hamilton', 'Turing', 'Liskov', 'Perlman'];
const CITIES = ['London', 'Dhaka', 'Berlin', 'Toronto', 'Tokyo'];
const TOPICS = ['Indexes', 'Cursors', 'Schemas', 'Types', 'Caching', 'Transactions'];
const DAY = 86_400_000;

export interface QueryLog {
  model: string;
  method: 'findMany' | 'count';
  args: Record<string, unknown>;
}

/** A fresh client with its own data. `log` receives every query, like Prisma's query events. */
export function createClient({
  log = () => undefined,
  caseInsensitive = false,
}: { log?: (query: QueryLog) => void; caseInsensitive?: boolean } = {}): ExampleClient {
  const users = Array.from({ length: 48 }, (_, i) => {
    const first = FIRST[i % FIRST.length] ?? '';
    const last = LAST[(i * 3) % LAST.length] ?? '';
    return {
      id: i + 1,
      email: `${first}.${last}${String(i + 1)}@example.com`.toLowerCase(),
      name: i % 11 === 10 ? null : `${first} ${last}`,
      role: i % 9 === 0 ? 'ADMIN' : i % 4 === 0 ? 'EDITOR' : 'MEMBER',
      status: i % 7 === 6 ? 'SUSPENDED' : 'ACTIVE',
      tenantId: i % 3 === 0 ? 'acme' : 'globex',
      passwordHash: 'secret',
      // Four users per day: a sort on createdAt alone has ties, like real data.
      createdAt: new Date(Date.UTC(2026, 0, 1) + Math.floor(i / 4) * DAY),
      deletedAt: i % 13 === 12 ? new Date(Date.UTC(2026, 2, 1)) : null,
      profile: null as Record<string, unknown> | null,
      posts: [] as Record<string, unknown>[],
    };
  });
  const profiles = users
    .filter((user) => user.id % 6 !== 0)
    .map((user, i) => {
      const profile = {
        id: i + 1,
        bio: `Writes about ${(TOPICS[i % TOPICS.length] ?? '').toLowerCase()} and databases`,
        city: CITIES[i % CITIES.length],
        followers: (i * 137) % 5000,
        user,
      };
      user.profile = profile;
      return profile;
    });
  const posts = Array.from({ length: 96 }, (_, i) => {
    const author = users[(i * 5) % users.length] as (typeof users)[number];
    const post = {
      id: `post_${String(i + 1).padStart(3, '0')}`,
      title: `${TOPICS[i % TOPICS.length] ?? ''} in practice, part ${String((i % 8) + 1)}`,
      status: i % 5 === 4 ? 'DRAFT' : 'PUBLISHED',
      views: (i * 977) % 10_000,
      publishedAt: new Date(Date.UTC(2026, 1, 1) + Math.floor(i / 3) * DAY),
      authorId: author.id,
      author,
    };
    author.posts.push(post);
    return post;
  });
  const events = Array.from({ length: 30 }, (_, i) => ({
    id: 9_007_199_254_740_993n + BigInt(i),
    at: new Date(Date.UTC(2026, 3, 1) + i * 60_000),
    action: i % 2 === 0 ? 'login' : 'export',
  }));

  const userModel: MemoryModel = { name: 'user', rows: users, relations: {}, caseInsensitive };
  const profileModel: MemoryModel = {
    name: 'profile',
    rows: profiles,
    relations: {},
    caseInsensitive,
  };
  const postModel: MemoryModel = { name: 'post', rows: posts, relations: {}, caseInsensitive };
  userModel.relations = { profile: profileModel, posts: postModel };
  profileModel.relations = { user: userModel };
  postModel.relations = { author: userModel };

  return {
    user: createDelegate(userModel, log),
    post: createDelegate(postModel, log),
    auditEvent: createDelegate({ name: 'auditEvent', rows: events, relations: {} }, log),
  } as unknown as ExampleClient;
}

export const prisma = createClient();
