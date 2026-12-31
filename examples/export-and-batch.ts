import { QueryBuilder } from 'query-builder-prisma';
import { prisma } from './prisma';

// #region iterate
/** Walk a whole table in constant memory: one page at a time, no slow OFFSET. */
export async function* allPosts(size = 500) {
  let cursor: string | null = null;
  do {
    const { data, meta } = await new QueryBuilder(prisma.post)
      .filter({ status: 'PUBLISHED' })
      .sortBy({ sortBy: 'id', sortOrder: 'asc' })
      .cursorPaginate({ cursor, limit: size })
      .select({ id: true, title: true, views: true })
      .executeWithCursor();
    yield* data;
    cursor = meta.nextCursor;
  } while (cursor !== null);
}
// #endregion iterate

// #region csv
/** Stream a CSV: `new Response(csvStream())` in any web-standard handler. */
export function csvStream() {
  const quote = (value: unknown) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = allPosts();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('id,title,views\n'));
    },
    async pull(controller) {
      const { value, done } = await rows.next();
      if (done) return controller.close();
      const line = [value.id, value.title, value.views].map(quote).join(',');
      controller.enqueue(new TextEncoder().encode(`${line}\n`));
    },
  });
}
// #endregion csv

// #region job
/**
 * A resumable job. `save` stores the cursor after each batch, so a restart continues there. Rows may
 * leave the filter while the job runs (that is what processing does): none is skipped.
 */
export async function processSuspended(
  handle: (userIds: number[]) => Promise<void>,
  save: (cursor: string | null) => Promise<void>,
  cursor: string | null = null,
) {
  for (;;) {
    const { data, meta } = await new QueryBuilder(prisma.user)
      .filter({ status: 'SUSPENDED' })
      .sortBy({ sortBy: 'id', sortOrder: 'asc' })
      .cursorPaginate({ cursor, cursorType: 'number', limit: 3 })
      .select({ id: true })
      .executeWithCursor();
    if (data.length > 0) await handle(data.map((user) => user.id));
    cursor = meta.nextCursor;
    await save(cursor);
    if (cursor === null) return;
  }
}
// #endregion job
