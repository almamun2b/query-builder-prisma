<script setup lang="ts">
/** The live demo: the real library on the in-memory client of `examples/`. */
import {
  DIALECT_CAPABILITIES,
  QueryBuilder,
  QueryInputError,
  type SortOrder,
} from 'query-builder-prisma';
import { computed, reactive, ref, watch } from 'vue';
import {
  createClient,
  type QueryLog,
  type Role,
  type UserStatus,
} from '../../../../examples/prisma';
import { format } from '../format';

const SORTABLE = ['createdAt', 'email', 'name', 'profile.followers'];

const defaults = {
  q: 'ada',
  role: '',
  status: '',
  from: '',
  sort: 'createdAt',
  order: 'desc',
  mode: 'offset',
  page: '1',
  limit: '5',
  fields: 'some',
  dialect: 'postgresql',
};
const form = reactive({ ...defaults });
const cursor = reactive({ value: '', direction: 'forward' as 'forward' | 'backward' });

const presets: { label: string; values: Partial<typeof defaults> }[] = [
  { label: 'Admin table', values: {} },
  { label: 'Infinite scroll', values: { q: '', mode: 'cursor', status: 'ACTIVE' } },
  { label: 'Relation sort', values: { q: '', sort: 'profile.followers' } },
  { label: 'Missing dialect', values: { q: 'dhaka', dialect: '' } },
  { label: 'Forbidden sort field', values: { sort: 'passwordHash' } },
];
const apply = (values: Partial<typeof defaults>) => Object.assign(form, defaults, values);

// A page or cursor belongs to one sort and one filter: any other change starts over.
watch(
  () => JSON.stringify({ ...form, page: null }),
  () => {
    form.page = '1';
    Object.assign(cursor, { value: '', direction: 'forward' });
  },
  { flush: 'sync' },
);

const url = computed(() => {
  const params = new URLSearchParams();
  for (const key of ['q', 'role', 'status', 'from', 'sort', 'order'] as const) {
    if (form[key]) params.set(key, form[key]);
  }
  if (form.mode === 'offset') params.set('page', form.page);
  else if (cursor.value)
    params.set(cursor.direction === 'forward' ? 'after' : 'before', cursor.value);
  params.set('limit', form.limit);
  return `/users?${params.toString()}`;
});

type Row = Record<string, unknown>;
interface Outcome {
  rows: Row[];
  meta: Record<string, unknown>;
  queries: QueryLog[];
  error?: { param: string; message: string };
}

async function run(): Promise<Outcome> {
  const queries: QueryLog[] = [];
  const dialect = form.dialect || 'universal';
  const collation = DIALECT_CAPABILITIES[dialect as keyof typeof DIALECT_CAPABILITIES];
  const db = createClient({
    log: (query) => queries.push(query),
    caseInsensitive: collation.caseInsensitiveCollation,
  });
  try {
    const query = new QueryBuilder(db.user, { dialect })
      .search({ searchText: form.q, fields: ['name', 'email', 'profile.city'] })
      .filter({
        role: (form.role || undefined) as Role | undefined,
        status: (form.status || undefined) as UserStatus | undefined,
      })
      .range({ createdAt: { from: form.from ? new Date(form.from) : undefined } })
      .sortBy({ sortBy: form.sort, sortOrder: form.order as SortOrder, allowed: SORTABLE });
    const shaped =
      form.fields === 'some'
        ? query.select({ id: true, email: true, role: true, createdAt: true })
        : query.omit({ passwordHash: true });
    const { data, meta } =
      form.mode === 'offset'
        ? await shaped.paginate({ page: form.page, limit: form.limit }).executeWithMeta()
        : await shaped
            .cursorPaginate({
              cursor: cursor.value,
              cursorType: 'number',
              direction: cursor.direction,
              limit: form.limit,
              strict: true,
            })
            .executeWithCursor();
    return { rows: data as unknown as Row[], meta: { ...meta }, queries };
  } catch (error) {
    if (!(error instanceof QueryInputError)) throw error;
    const { param, message } = error;
    return { rows: [], meta: {}, queries, error: { param, message } };
  }
}

const outcome = ref<Outcome>(await run());
watch([form, cursor], async () => (outcome.value = await run()));

const code = computed(() => {
  const lines = [
    form.dialect
      ? `new QueryBuilder(prisma.user, { dialect: '${form.dialect}' })`
      : 'new QueryBuilder(prisma.user)',
    "  .search({ searchText: query.q, fields: ['name', 'email', 'profile.city'] })",
    '  .filter({ role: query.role, status: query.status })',
    '  .range({ createdAt: { from: query.from } })',
    '  .sortBy({ sortBy: query.sort, sortOrder: query.order, allowed: SORTABLE })',
    form.fields === 'some'
      ? '  .select({ id: true, email: true, role: true, createdAt: true })'
      : '  .omit({ passwordHash: true })',
  ];
  if (form.mode === 'offset') {
    lines.push('  .paginate({ page: query.page, limit: query.limit })', '  .executeWithMeta()');
  } else {
    const direction = cursor.direction === 'backward' ? ", direction: 'backward'" : '';
    const source = cursor.direction === 'backward' ? 'query.before' : 'query.after';
    lines.push(
      `  .cursorPaginate({ cursor: ${source}, cursorType: 'number'${direction},`,
      '    limit: query.limit, strict: true })',
      '  .executeWithCursor()',
    );
  }
  return lines.join('\n');
});

/** The queries as sent. A count with the same condition is shortened instead of printed twice. */
const calls = computed(() => {
  const { queries } = outcome.value;
  const main = queries.find((query) => query.method === 'findMany');
  const ordered = [...queries].sort((a) => (a === main ? -1 : 1));
  return ordered
    .map((query) => {
      const where = format(query.args.where, 72);
      const isRepeated = query.method === 'count' && where === format(main?.args.where, 72);
      return isRepeated && query.args.where
        ? `prisma.${query.model}.count({ where }) // the same where, in parallel`
        : `prisma.${query.model}.${query.method}(${format(query.args, 72)})`;
    })
    .join('\n\n');
});

const columns = computed(() => Object.keys(outcome.value.rows[0] ?? {}));
const cell = (value: unknown) =>
  value instanceof Date
    ? value.toISOString().slice(0, 10)
    : value === null
      ? 'null'
      : String(value);

const summary = computed(() => {
  const { error, rows, queries, meta } = outcome.value;
  if (error) return `Refused with a 400. No query was sent.`;
  const total = typeof meta.total === 'number' ? ` of ${String(meta.total)}` : '';
  return `${String(rows.length)}${total} rows, ${String(queries.length)} ${queries.length === 1 ? 'query' : 'queries'}.`;
});

function turn(step: 1 | -1) {
  if (form.mode === 'offset') {
    form.page = String(Number(form.page) + step);
    return;
  }
  const next = step === 1 ? outcome.value.meta.nextCursor : outcome.value.meta.prevCursor;
  Object.assign(cursor, {
    value: String(next),
    direction: step === 1 ? 'forward' : 'backward',
  });
}
const canGoBack = computed(() =>
  form.mode === 'offset' ? Number(form.page) > 1 : outcome.value.meta.hasPrevPage === true,
);
const canGoOn = computed(() =>
  form.mode === 'offset'
    ? Number(form.page) < Number(outcome.value.meta.totalPage)
    : outcome.value.meta.hasNextPage === true,
);
</script>

<template>
  <div class="demo">
    <div class="demo-presets" role="group" aria-label="Start from">
      <button
        v-for="preset in presets"
        :key="preset.label"
        type="button"
        @click="apply(preset.values)"
      >
        {{ preset.label }}
      </button>
    </div>

    <div class="demo-grid">
      <search>
        <form class="demo-form" aria-label="Request parameters" @submit.prevent>
          <div class="field wide">
            <label for="demo-q">Search text (q)</label>
            <input
              id="demo-q"
              v-model="form.q"
              name="q"
              type="search"
              autocomplete="off"
              spellcheck="false"
            />
          </div>
          <div class="field">
            <label for="demo-role">Role</label>
            <select id="demo-role" v-model="form.role" name="role">
              <option value="">Any</option>
              <option value="ADMIN">ADMIN</option>
              <option value="EDITOR">EDITOR</option>
              <option value="MEMBER">MEMBER</option>
            </select>
          </div>
          <div class="field">
            <label for="demo-status">Status</label>
            <select id="demo-status" v-model="form.status" name="status">
              <option value="">Any</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>
          <div class="field">
            <label for="demo-from">Created from</label>
            <input
              id="demo-from"
              v-model="form.from"
              name="from"
              type="date"
              min="2026-01-01"
              max="2026-01-12"
            />
          </div>
          <div class="field">
            <label for="demo-limit">Page size</label>
            <select id="demo-limit" v-model="form.limit" name="limit">
              <option value="3">3</option>
              <option value="5">5</option>
              <option value="10">10</option>
            </select>
          </div>
          <div class="field">
            <label for="demo-sort">Sort by</label>
            <select id="demo-sort" v-model="form.sort" name="sort">
              <option v-for="field in SORTABLE" :key="field" :value="field">{{ field }}</option>
              <option value="passwordHash">passwordHash (not allowed)</option>
            </select>
          </div>
          <div class="field">
            <label for="demo-order">Order</label>
            <select id="demo-order" v-model="form.order" name="order">
              <option value="desc">desc</option>
              <option value="asc">asc</option>
            </select>
          </div>
          <div class="field">
            <label for="demo-mode">Pagination</label>
            <select id="demo-mode" v-model="form.mode" name="mode">
              <option value="offset">Page numbers</option>
              <option value="cursor">Cursor</option>
            </select>
          </div>
          <div class="field">
            <label for="demo-fields">Fields</label>
            <select id="demo-fields" v-model="form.fields" name="fields">
              <option value="some">select four</option>
              <option value="omit">omit passwordHash</option>
            </select>
          </div>
          <div class="field wide">
            <label for="demo-dialect">Database (dialect)</label>
            <select
              id="demo-dialect"
              v-model="form.dialect"
              name="dialect"
              aria-describedby="demo-dialect-help"
            >
              <option value="postgresql">postgresql</option>
              <option value="mysql">mysql</option>
              <option value="">not configured</option>
            </select>
            <p id="demo-dialect-help" class="help">
              Decides whether <code>mode: 'insensitive'</code> is sent.
            </p>
          </div>
        </form>
      </search>

      <div class="demo-output">
        <h2 id="demo-request">Request</h2>
        <pre tabindex="0" aria-labelledby="demo-request"><code>GET {{ url }}</code></pre>
        <h2 id="demo-code">Your code</h2>
        <pre tabindex="0" aria-labelledby="demo-code"><code>{{ code }}</code></pre>
        <h2 id="demo-args">What Prisma receives</h2>
        <pre
          v-if="outcome.queries.length > 0"
          tabindex="0"
          aria-labelledby="demo-args"
        ><code>{{ calls }}</code></pre>
        <p v-else class="demo-error">Nothing: the request was refused first.</p>
      </div>
    </div>

    <section class="demo-result" aria-labelledby="demo-result">
      <div class="demo-bar">
        <h2 id="demo-result">Result</h2>
        <p role="status">{{ summary }}</p>
        <div class="demo-pager">
          <button type="button" :aria-disabled="!canGoBack" @click="canGoBack && turn(-1)">
            Previous
          </button>
          <button type="button" :aria-disabled="!canGoOn" @click="canGoOn && turn(1)">Next</button>
        </div>
      </div>
      <pre
        v-if="outcome.error"
        class="demo-error"
      ><code>400 {{ format({ param: outcome.error.param, error: outcome.error.message }) }}</code></pre>
      <template v-else>
        <div
          v-if="outcome.rows.length > 0"
          class="demo-table"
          tabindex="0"
          role="region"
          aria-label="Rows"
        >
          <table>
            <thead>
              <tr>
                <th v-for="column in columns" :key="column" scope="col">{{ column }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in outcome.rows" :key="String(row.id)">
                <td v-for="column in columns" :key="column">{{ cell(row[column]) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else>No user matches. Clear a filter to see rows.</p>
        <pre><code>meta: {{ format(outcome.meta) }}</code></pre>
      </template>
    </section>
  </div>
</template>

<style scoped>
.demo {
  margin-top: 1.5rem;
}
.demo-presets,
.demo-pager {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.demo button {
  min-height: 2.5rem;
  padding: 0 0.875rem;
  border: 1px solid var(--vp-c-border);
  border-radius: 8px;
  color: var(--vp-c-text-1);
  font-weight: 540;
}
.demo button:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}
.demo button[aria-disabled='true'] {
  border-color: var(--vp-c-divider);
  color: var(--vp-c-text-3);
  cursor: not-allowed;
}
.demo-grid {
  display: grid;
  gap: 1.5rem;
  margin-top: 1.25rem;
}
.demo-grid > * {
  min-width: 0;
}
.demo-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  gap: 1rem 0.875rem;
}
.wide {
  grid-column: 1 / -1;
}
.field label {
  display: block;
  margin-bottom: 0.25rem;
  color: var(--vp-c-text-2);
  font-size: 0.875rem;
  font-weight: 540;
}
.field input,
.field select {
  box-sizing: border-box;
  width: 100%;
  min-height: 2.75rem;
  padding: 0 0.625rem;
  border: 1px solid var(--vp-c-text-3);
  border-radius: 8px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font: inherit;
  font-size: 1rem;
}
/* VitePress removes the arrow of every select. */
.field select {
  appearance: auto;
}
.demo :is(input, select, button, pre, .demo-table):focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
.help {
  margin: 0.375rem 0 0;
  color: var(--vp-c-text-2);
  font-size: 0.875rem;
  line-height: 1.5;
}
.demo h2 {
  margin: 0 0 0.375rem;
  padding: 0;
  border: 0;
  font-size: 1rem;
  letter-spacing: 0;
}
.demo pre {
  margin: 0 0 1.125rem;
  padding: 0.875rem 1rem;
  overflow-x: auto;
  border-radius: 8px;
  background: var(--vp-code-block-bg);
  border: 1px solid var(--vp-c-divider);
  font-size: 0.8125rem;
  line-height: 1.65;
}
.demo pre code {
  padding: 0;
  background: none;
  color: var(--vp-c-text-1);
  font-size: inherit;
}
.demo-error,
.demo .demo-error code {
  color: var(--vp-c-danger-1);
}
.demo-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-bottom: 0.75rem;
}
.demo-bar h2,
.demo-bar p {
  margin: 0;
}
.demo-bar p {
  color: var(--vp-c-text-2);
}
.demo-pager {
  margin-left: auto;
}
.demo-table {
  overflow-x: auto;
  margin-bottom: 1rem;
}
.demo-table table {
  display: table;
  width: 100%;
  margin: 0;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
.demo-table :is(th, td) {
  white-space: nowrap;
}
@media (min-width: 900px) {
  .demo-grid {
    grid-template-columns: 19rem minmax(0, 1fr);
  }
}
@media (pointer: coarse) {
  .demo button {
    min-height: 3rem;
  }
}
</style>
