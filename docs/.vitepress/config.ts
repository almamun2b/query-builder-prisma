import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContentLoader, defineConfig, type HeadConfig } from 'vitepress';

const SITE = 'https://almamun2b.github.io/query-builder-prisma/';
const REPO = 'https://github.com/almamun2b/query-builder-prisma';
const NAME = 'query-builder-prisma';
const DESCRIPTION =
  'Type-safe, fluent query builder for Prisma: search, filters, sorting, offset and cursor pagination from request parameters. Zero dependencies. Prisma 5, 6 and 7.';
const AUTHOR = { '@type': 'Person', name: 'Mamun', url: 'https://github.com/almamun2b' };

/** Kept for old links only; it points to its successor. */
const LEGACY = ['examples/use-cases.md'];

const sidebar = [
  {
    text: 'Start',
    items: [
      { text: 'Getting started', link: '/getting-started' },
      { text: 'Live demo', link: '/demo' },
      { text: 'Prisma versions', link: '/guides/prisma-versions' },
      { text: 'Upgrade to 0.4', link: '/guides/migration-0.4' },
    ],
  },
  {
    text: 'Guides',
    items: [
      { text: 'Filtering and search', link: '/guides/filtering' },
      { text: 'Sorting', link: '/guides/sorting' },
      { text: 'Offset pagination', link: '/guides/pagination' },
      { text: 'Cursor pagination', link: '/guides/cursor-pagination' },
      { text: 'Select, include, omit', link: '/guides/projections' },
      { text: 'Databases (dialects)', link: '/guides/dialects' },
      { text: 'Performance and indexes', link: '/guides/performance' },
      { text: 'Advanced patterns', link: '/guides/advanced' },
    ],
  },
  {
    text: 'Examples',
    items: [
      { text: 'All examples', link: '/examples/' },
      { text: 'Search and filter', link: '/examples/search-and-filter' },
      { text: 'Sorting', link: '/examples/sorting' },
      { text: 'Tables and totals', link: '/examples/offset-pagination' },
      { text: 'Infinite scroll and feeds', link: '/examples/cursor-pagination' },
      { text: 'Typed results', link: '/examples/projections' },
      { text: 'Soft delete and tenants', link: '/examples/multi-tenant' },
      { text: 'Validation and errors', link: '/examples/validation' },
      { text: 'Next.js, NestJS, Express…', link: '/framework-recipes' },
      { text: 'GraphQL (Relay)', link: '/examples/graphql-relay' },
      { text: 'Exports and batch jobs', link: '/examples/export-and-batch' },
      { text: 'Testing your code', link: '/examples/testing' },
    ],
  },
  {
    text: 'Reference',
    items: [
      { text: 'QueryBuilder', link: '/api/query-builder' },
      { text: 'Functions and errors', link: '/api/functions' },
      { text: 'Types', link: '/api/types' },
      { text: 'Behavior contracts', link: '/behavior-contracts' },
      { text: 'Known limitations', link: '/known-limitations' },
      { text: 'FAQ and troubleshooting', link: '/faq' },
    ],
  },
];

const pathOf = (page: string) => page.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '');

/** Question and answer pairs of the FAQ page, for FAQPage structured data. */
function faqEntities() {
  const source = readFileSync(new URL('../faq.md', import.meta.url), 'utf8');
  return source
    .split(/^### /m)
    .slice(1)
    .map((block) => {
      const [question = '', ...rest] = block.split('\n');
      const text = rest
        .join('\n')
        .replace(/^## .*$/gms, '')
        .replace(/```[\s\S]*?```/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[`*]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        '@type': 'Question',
        name: question.trim(),
        acceptedAnswer: { '@type': 'Answer', text },
      };
    });
}

function structuredData(page: string, title: string, description: string): object[] {
  const url = SITE + pathOf(page);
  if (page === 'index.md') {
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareSourceCode',
        name: NAME,
        description: DESCRIPTION,
        url: SITE,
        codeRepository: REPO,
        license: 'https://opensource.org/licenses/MIT',
        programmingLanguage: 'TypeScript',
        runtimePlatform: 'Node.js',
        author: AUTHOR,
        sameAs: `https://www.npmjs.com/package/${NAME}`,
      },
      { '@context': 'https://schema.org', '@type': 'WebSite', name: NAME, url: SITE },
    ];
  }
  const section = sidebar.find((group) =>
    group.items.some((item) => item.link === `/${pathOf(page)}`),
  );
  const crumbs = [
    { name: NAME, item: SITE },
    ...(section?.text === 'Examples' && page !== 'examples/index.md'
      ? [{ name: 'Examples', item: `${SITE}examples/` }]
      : []),
    { name: title, item: url },
  ];
  return [
    page === 'faq.md'
      ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqEntities() }
      : {
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline: title,
          description,
          url,
          author: AUTHOR,
          isPartOf: { '@type': 'WebSite', name: NAME, url: SITE },
        },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((crumb, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        ...crumb,
      })),
    },
  ];
}

export default defineConfig({
  title: NAME,
  titleTemplate: ':title | query-builder-prisma',
  description: DESCRIPTION,
  lang: 'en-US',
  base: '/query-builder-prisma/',
  srcExclude: ['AUDIT.md', 'README.md'],
  cleanUrls: true,
  lastUpdated: true,
  sitemap: {
    hostname: SITE,
    transformItems: (items) =>
      items.filter((item) => !LEGACY.some((page) => item.url.endsWith(pathOf(page)))),
  },

  head: [
    ['link', { rel: 'icon', href: '/query-builder-prisma/favicon.svg', type: 'image/svg+xml' }],
    ['meta', { name: 'theme-color', content: '#0b6e5f' }],
    ['meta', { property: 'og:site_name', content: NAME }],
    ['meta', { property: 'og:image', content: `${SITE}og-image.png` }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    ['meta', { property: 'og:image:alt', content: 'A query string turning into Prisma arguments' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    // Set the repository variable GOOGLE_SITE_VERIFICATION to verify in Search Console.
    ...(process.env.GOOGLE_SITE_VERIFICATION
      ? ([
          [
            'meta',
            { name: 'google-site-verification', content: process.env.GOOGLE_SITE_VERIFICATION },
          ],
        ] satisfies HeadConfig[])
      : []),
  ],

  transformHead({ page, pageData, title, description }) {
    if (page === '404.md') {
      return [['meta', { name: 'robots', content: 'noindex' }]];
    }
    const legacy = LEGACY.includes(page);
    const url = SITE + (legacy ? 'examples/' : pathOf(page));
    return [
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:type', content: page === 'index.md' ? 'website' : 'article' }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ...(legacy
        ? []
        : structuredData(page, pageData.title, description).map((data): HeadConfig => [
            'script',
            { type: 'application/ld+json' },
            JSON.stringify(data),
          ])),
    ];
  },

  /** llms.txt: the page list with descriptions, for AI assistants (https://llmstxt.org). */
  async buildEnd({ outDir }) {
    const pages = await createContentLoader('**/*.md').load();
    const byUrl = new Map(pages.map((page) => [page.url.replace(/\/index$/, '/'), page]));
    const sections = sidebar.map(({ text, items }) => {
      const lines = items.map((item) => {
        const about = byUrl.get(item.link)?.frontmatter.description as string | undefined;
        return `- [${item.text}](${SITE}${item.link.slice(1)})${about ? `: ${about}` : ''}`;
      });
      return `## ${text}\n\n${lines.join('\n')}`;
    });
    writeFileSync(
      join(outDir, 'llms.txt'),
      `# ${NAME}\n\n> ${DESCRIPTION}\n\nInstall: \`npm install ${NAME}\`. Source: ${REPO}\n\n${sections.join('\n\n')}\n`,
    );
  },

  markdown: {
    theme: { light: 'github-light-default', dark: 'github-dark-default' },
    config(md) {
      // The README links to the published site; inside the site those are local links.
      md.core.ruler.push('local-site-links', (state) => {
        for (const token of state.tokens.flatMap((block) => block.children ?? [])) {
          const href = token.type === 'link_open' ? token.attrGet('href') : null;
          if (href?.startsWith(SITE)) token.attrSet('href', `/${href.slice(SITE.length)}`);
        }
      });
    },
  },

  vite: {
    // The demo and the examples run the library's source, not a published copy.
    resolve: {
      alias: {
        'query-builder-prisma': fileURLToPath(new URL('../../src/index.ts', import.meta.url)),
      },
    },
  },

  themeConfig: {
    logo: { src: '/favicon.svg', alt: '' },
    nav: [
      { text: 'Guide', link: '/getting-started', activeMatch: '^/(getting-started|guides/)' },
      { text: 'Examples', link: '/examples/', activeMatch: '^/(examples/|framework-recipes)' },
      { text: 'Demo', link: '/demo' },
      { text: 'API', link: '/api/query-builder', activeMatch: '^/api/' },
      {
        text: 'More',
        items: [
          { text: 'Known limitations', link: '/known-limitations' },
          { text: 'FAQ', link: '/faq' },
          { text: 'Changelog', link: `${REPO}/blob/main/CHANGELOG.md` },
          { text: 'npm', link: `https://www.npmjs.com/package/${NAME}` },
        ],
      },
    ],
    sidebar,
    outline: [2, 3],
    socialLinks: [
      { icon: 'npm', link: `https://www.npmjs.com/package/${NAME}`, ariaLabel: 'npm package' },
      { icon: 'github', link: REPO, ariaLabel: 'GitHub repository' },
    ],
    search: { provider: 'local' },
    editLink: { pattern: `${REPO}/edit/main/docs/:path`, text: 'Edit this page on GitHub' },
    footer: {
      message: `Released under the <a href="${REPO}/blob/main/LICENSE">MIT License</a>. <a href="https://www.npmjs.com/package/${NAME}">npm</a> · <a href="${REPO}">GitHub</a>. Not affiliated with Prisma.`,
    },
  },
});
