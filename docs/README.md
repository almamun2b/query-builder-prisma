# Documentation source

Published at <https://almamun2b.github.io/query-builder-prisma/>. Read it there: the pages import
code from [`examples/`](../examples), which GitHub does not render.

- `npm run docs:dev` starts the site locally, `npm run docs:build` fails on dead links.
- `examples/*.ts` holds the code the pages show. `npm test` runs all of it.
- `.vitepress/theme` holds the theme, the home page and the live demo, which runs `src/` itself.
- Known limitations and behavior contracts are written once, in `known-limitations.md` and
  `behavior-contracts.md`. The root README stays short and links to them.
