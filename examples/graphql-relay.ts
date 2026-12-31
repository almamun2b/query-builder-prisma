import { QueryBuilder, QueryInputError } from 'query-builder-prisma';
import { prisma } from './prisma';

// #region relay
interface ConnectionArgs {
  first?: number | null;
  after?: string | null;
  last?: number | null;
  before?: string | null;
}

const encode = (id: string) => btoa(`post:${id}`);
const decode = (param: string, cursor?: string | null) => {
  if (!cursor) return undefined;
  try {
    const [type, id] = atob(cursor).split(':');
    if (type === 'post' && id) return id;
  } catch {
    // not base64: fall through
  }
  throw new QueryInputError(param, `Invalid ${param} cursor.`);
};

/** Resolver for `posts(first, after, last, before): PostConnection!`. */
export async function postConnection(args: ConnectionArgs) {
  const backward = args.last != null || args.before != null;
  const { data, meta } = await new QueryBuilder(prisma.post)
    .filter({ status: 'PUBLISHED' })
    .sortBy({ sortBy: 'publishedAt', sortOrder: 'desc' })
    .cursorPaginate({
      cursor: backward ? decode('before', args.before) : decode('after', args.after),
      direction: backward ? 'backward' : 'forward',
      limit: (backward ? args.last : args.first) ?? 20,
      strict: true,
    })
    .executeWithCursor();

  const edges = data.map((node) => ({ node, cursor: encode(node.id) }));
  return {
    edges,
    pageInfo: {
      hasNextPage: meta.hasNextPage,
      hasPreviousPage: meta.hasPrevPage,
      startCursor: edges[0]?.cursor ?? null,
      endCursor: edges.at(-1)?.cursor ?? null,
    },
  };
}
// #endregion relay
