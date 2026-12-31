import { QueryBuilder } from 'query-builder-prisma';
import { prisma } from './prisma';

// #region infinite-scroll
/** GET /feed?cursor= - send meta.nextCursor back for the next chunk. */
export function feed(cursor?: string) {
  return new QueryBuilder(prisma.post)
    .filter({ status: 'PUBLISHED' })
    .sortBy({ sortBy: 'publishedAt', sortOrder: 'desc' }) // may have ties: id is added for you
    .cursorPaginate({ cursor, limit: 10 }) // cursorField defaults to the unique `id`
    .select({ id: true, title: true, publishedAt: true })
    .executeWithCursor();
}
// #endregion infinite-scroll

// #region both-ways
/** Next and previous buttons. Rows keep the sort order in both directions. */
export function feedPage(query: { after?: string; before?: string }) {
  return new QueryBuilder(prisma.post)
    .filter({ status: 'PUBLISHED' })
    .sortBy({ sortBy: 'publishedAt', sortOrder: 'desc' })
    .cursorPaginate({
      cursor: query.before ?? query.after,
      direction: query.before ? 'backward' : 'forward',
      limit: 10,
      strict: true, // never show a dead button
    })
    .executeWithCursor();
}
// #endregion both-ways

// #region int-id
/** Int id: cursors travel as strings, so say what the column holds. */
export function usersAfter(cursor?: string) {
  return new QueryBuilder(prisma.user)
    .sortBy({ sortBy: 'createdAt', sortOrder: 'desc' })
    .cursorPaginate({ cursor, cursorType: 'number', limit: 10 })
    .executeWithCursor();
}
// #endregion int-id

// #region bigint-id
/** BigInt id: exact beyond Number.MAX_SAFE_INTEGER. */
export function eventsAfter(cursor?: string) {
  return new QueryBuilder(prisma.auditEvent)
    .sortBy({ sortBy: 'id', sortOrder: 'asc' })
    .cursorPaginate({ cursor, cursorType: 'bigint', limit: 10 })
    .executeWithCursor();
}
// #endregion bigint-id

// #region date-cursor
/** A DateTime cursor works only when the column is @unique in your schema. */
export function eventsByTime(cursor?: string) {
  return new QueryBuilder(prisma.auditEvent)
    .sortBy({ sortBy: 'at', sortOrder: 'asc' })
    .cursorPaginate({ cursor, cursorType: 'date', cursorField: 'at', limit: 10 })
    .executeWithCursor();
}
// #endregion date-cursor

// #region chat
/** Chat history: newest at the bottom, older messages load when the user scrolls up. */
export async function chatHistory(oldestLoadedId?: string) {
  const { data, meta } = await new QueryBuilder(prisma.post)
    .sortBy({ sortBy: 'publishedAt', sortOrder: 'asc' })
    .cursorPaginate({ cursor: oldestLoadedId, direction: 'backward', limit: 20 })
    .executeWithCursor();
  return { messages: data, loadOlder: meta.prevCursor }; // oldest first: prepend as it is
}
// #endregion chat
