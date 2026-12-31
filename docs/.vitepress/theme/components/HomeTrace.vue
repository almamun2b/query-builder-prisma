<script setup lang="ts">
/**
 * The hero: each request parameter and the Prisma arguments it produces share a colour. The
 * arguments come from the library itself, so the picture cannot be wrong.
 */
import { QueryBuilder } from 'query-builder-prisma';
import { computed, reactive } from 'vue';
import { prisma } from '../../../../examples/prisma';
import { format } from '../format';

const params = [
  { key: 'q', value: 'ada', part: 'where' },
  { key: 'role', value: 'ADMIN', part: 'where' },
  { key: 'from', value: '2026-01-01', part: 'where' },
  { key: 'sort', value: 'createdAt', part: 'orderBy' },
  { key: 'page', value: '2', part: 'page' },
] as const;
type Key = (typeof params)[number]['key'];

const enabled = reactive<Record<Key, boolean>>({
  q: true,
  role: true,
  from: true,
  sort: true,
  page: true,
});

const lines = computed(() => {
  const query = new QueryBuilder(prisma.user, { dialect: 'postgresql' })
    .search({ searchText: enabled.q ? 'ada' : undefined, fields: ['name', 'email'] })
    .filter({ role: enabled.role ? 'ADMIN' : undefined })
    .range({ createdAt: { from: enabled.from ? new Date('2026-01-01') : undefined } })
    .sortBy({ sortBy: enabled.sort ? 'createdAt' : undefined, sortOrder: 'desc' });
  if (enabled.page) query.paginate({ page: '2', limit: 20 });
  const args = query.buildArgs();

  const out: { text: string; key?: Key }[] = [{ text: '{' }];
  const add = (indent: number, text: string, key?: Key) => {
    for (const line of text.split('\n')) out.push({ text: ' '.repeat(indent) + line, key });
  };
  const active = params.filter((param) => param.part === 'where' && enabled[param.key]);
  const conditions = (args.where?.AND ?? (args.where ? [args.where] : [])) as unknown[];
  if (conditions.length > 1) {
    add(2, 'where: { AND: [');
    conditions.forEach((item, i) => add(4, `${format(item, 58)},`, active[i]?.key));
    add(2, '] },');
  } else if (conditions.length === 1) {
    add(2, `where: ${format(conditions[0], 54)},`, active[0]?.key);
  }
  if (args.orderBy) add(2, `orderBy: ${format(args.orderBy)},`, 'sort');
  if (enabled.page) add(2, `take: ${String(args.take)},\nskip: ${String(args.skip)},`, 'page');
  add(0, '}');
  return out;
});
</script>

<template>
  <figure class="trace">
    <figcaption class="trace-caption">
      Switch a parameter off and watch its arguments go.
    </figcaption>
    <div class="trace-url" role="group" aria-label="Request parameters">
      <span class="trace-path">GET /users</span>
      <span v-for="(param, i) in params" :key="param.key" class="trace-param">
        <span class="trace-separator" aria-hidden="true">{{ i === 0 ? '?' : '&amp;' }}</span>
        <button
          type="button"
          :class="['trace-chip', `tone-${param.key}`]"
          :aria-pressed="enabled[param.key]"
          @click="enabled[param.key] = !enabled[param.key]"
        >
          {{ param.key }}={{ param.value }}
        </button>
      </span>
    </div>
    <p class="trace-call">prisma.user.findMany(</p>
    <pre
      class="trace-args"
      tabindex="0"
      aria-label="Prisma arguments"
    ><code><span v-for="(line, i) in lines" :key="i" :class="['trace-line', line.key && `tone-${line.key}`]">{{ line.text }}
</span></code></pre>
    <p class="trace-call">)</p>
  </figure>
</template>

<style scoped>
.trace {
  margin: 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-code-block-bg);
  padding: 1.25rem 0;
  font-family: var(--vp-font-family-mono);
  font-size: 0.8125rem;
  line-height: 1.7;
}
.trace-caption {
  padding: 0 1.25rem 0.75rem;
  font-family: var(--vp-font-family-base);
  color: var(--vp-c-text-2);
}
.trace-url {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  row-gap: 0.375rem;
  padding: 0 1.25rem 1rem;
  border-bottom: 1px solid var(--vp-c-divider);
}
.trace-path {
  color: var(--vp-c-text-1);
}
.trace-separator {
  padding-inline: 0.25rem;
  color: var(--vp-c-text-3);
}
.trace-chip {
  min-height: 1.75rem;
  padding: 0 0.5rem;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 13%, transparent);
  font: inherit;
  cursor: pointer;
}
.trace-chip:hover {
  border-color: var(--tone);
}
.trace-chip[aria-pressed='false'] {
  color: var(--vp-c-text-2);
  background: none;
  border: 1px dashed var(--vp-c-border);
  text-decoration: line-through;
}
.trace-call {
  margin: 0;
  padding: 0.75rem 1.25rem 0;
  color: var(--vp-c-text-2);
}
.trace-call + .trace-args {
  padding-top: 0.25rem;
}
.trace-args + .trace-call {
  padding-top: 0.25rem;
}
.trace-args {
  /* Tall enough for every parameter, so switching one off does not move the page. */
  min-height: 23em;
  margin: 0;
  overflow-x: auto;
}
.trace-args code {
  display: block;
  width: max-content;
  min-width: 100%;
}
.trace-line {
  display: block;
  padding-inline: 1.25rem;
  color: var(--vp-c-text-1);
}
.trace-line[class*='tone-'] {
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 9%, transparent);
}
@media (pointer: coarse) {
  .trace-chip {
    min-height: 2.5rem;
  }
}
</style>
