# Project audit: 2026-12-31

This replaces the audit of 2026-11-02. It covers the whole repository at `v0.3.2` plus `main`: source, types, tests,
CI, releases, documentation, search visibility and project structure.

**How it was done.** Every source, test, workflow and documentation file was read. Each suspected defect was
reproduced before it was fixed: on the published 0.3.2 build, on real Prisma 5.22, 6.19 and 7.10 clients with SQLite
and PostgreSQL, or in the release logs. Suspicions that did not hold were dropped, for example that cursors fail
on nullable sort columns.

**Verdict.** The architecture is sound and stays: a small core, capabilities as data, no dependencies, publishing
without tokens. What failed was everything that a fake database cannot show. Cursor pagination lost rows, relation
types were missing with a real client, and a supported version was claimed that cannot work. The unit tests were green
throughout. The most important result of this audit is therefore not a single fix but the test suite against real
Prisma clients.

## Findings

Severity: **critical** = wrong data, a false claim or lost releases; **high** = common use breaks; **medium** = wrong
in some cases; **low** = edge case.

### Correctness

| #   | Severity | Finding                                                                                                                                                                                 | Evidence                                                                                                          |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | critical | Sorting by a column with equal values and paging by `id` loses and repeats rows. The order is not total, and Prisma then reads without a `LIMIT`                                        | PostgreSQL: 1,003 rows walked, 753 returned, 647 different. 20,000 rows: 15.7–25.3 ms per page against 2.6–4.1 ms |
| 2   | high     | A row is lost when the cursor row stops matching the filter between two pages. `cursor` with `skip: 1` then skips an unseen row                                                         | Prisma 5, 6 and 7: cursor 2 filtered out of 1, 3, 4, 5 returned 4, 5                                              |
| 3   | high     | With a generated client, relations in `select` and `include` are typed `unknown`, although the documentation promised exact types. Nested `omit` was ignored, which made the type wrong | type comparison with Prisma's own inference                                                                       |
| 4   | high     | `strict: true` reports `hasNextPage: false` when walking back from a last page with one row. The user is stuck                                                                          | reproduced on 0.3.2                                                                                               |
| 5   | medium   | `custom({ omit })` with `select()` sends both. Prisma rejects that                                                                                                                      | reproduced                                                                                                        |
| 6   | medium   | `execute()` after `cursorPaginate()` returns one row too many. Totals of `distinct` queries are too high                                                                                | was documented as a limitation                                                                                    |
| 7   | low      | `range({ x: { from: null } })` sends `gte: null`. `buildArgs()` hands out internal objects. `strictNumbers` accepts fractions                                                           | reproduced                                                                                                        |

### Input and security

| #   | Severity | Finding                                                                                                                                                      |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 8   | high     | The documentation recommended passing raw query values to `filter()`. Express turns `?role[not]=ADMIN` into an operator, so a client could change the filter |
| 9   | medium   | `sortBy()` had no allow-list. A client could sort by any column, `passwordHash` included                                                                     |
| 10  | medium   | `?sort=a&sort=b` failed with `path.split is not a function`. A wrong `sortOrder` reached Prisma. There was no error type to tell bad input from a bug        |
| 11  | medium   | Without a dialect, `search()` is silently case-sensitive on PostgreSQL. The first README example set none                                                    |

### Releases and CI

| #   | Severity | Finding                                                                                                                                                                    |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12  | critical | Commit `9c8c553` is typed `docs:` but changes `src/`. It was never released, so the README described behavior that npm did not have                                        |
| 13  | high     | semantic-release pushes the tag before `npm publish` runs the checks. A failing check would leave a tag without a version, and a re-run does nothing                       |
| 14  | medium   | No CI job used the packed package, the claimed Node 18, or any Prisma client. No permissions were set, formatting was not checked, and actions were outdated               |
| 15  | medium   | The branch ruleset requires a pull request but no passing check: a red pull request can be merged and released                                                             |
| 21  | high     | The release parser did not read `!`. A commit or a squashed pull request typed `feat!:` without a `BREAKING CHANGE:` footer released nothing, and CI passed it             | `commit-analyzer` run on the real config: `feat!: x` gave no release |
| 22  | medium   | The release-intent check counted a revert without `This reverts commit <sha>.` as releasing. The release tool does not, so a reverted `src/` change could stay unpublished | a test compares the check with the analyzer: 3 forms disagreed       |

### Documentation and search

| #   | Severity | Finding                                                                                                                                                                          |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 16  | critical | "Works with Prisma 5, 6, 7, 8 and all future versions." Prisma 8 has no `findMany` and no `count`                                                                                |
| 17  | high     | README, guides and use cases used `cursorField: 'createdAt'`. Prisma rejects a column that is not unique                                                                         |
| 18  | medium   | Wrong facts: SQLite search is case-sensitive, breaking changes release a major version, a use case read a field that does not exist, another had the wrong direction             |
| 19  | medium   | Examples were text that nothing compiled or ran. There was no demo, and no page for validation, performance, versions or troubleshooting                                         |
| 20  | medium   | Search: a weak home page title, one social preview and one structured-data block for all pages, a missing favicon, an indexable 404 page. The package has no stars and few links |

## Performance

| What                                                                | Before       | After                            |
| ------------------------------------------------------------------- | ------------ | -------------------------------- |
| Cursor page in 20,000 rows with equal sort values, Prisma 7, SQLite | 15.9 ms      | 3.9 ms                           |
| The same on PostgreSQL                                              | 15.7 ms      | 4.0 ms                           |
| Extra query for `strict: true`                                      | always       | only when the cursor row is gone |
| Building a query with search, filter, range, sort and page          | not measured | about 1.3 µs                     |
| Size, minified and compressed                                       | not measured | 4.7 kB                           |

The remaining cost is in the database: indexes, `COUNT`, and `LIKE '%text%'`. The
[performance guide](./guides/performance.md) covers each.

## Prisma 8: a design for later

Prisma 8 replaced the arguments object with a chain: `where().orderBy().limit().all()`, and counting with
`aggregate()`. An adapter is possible without giving up a design rule:

1. Split `compose()` in two: a neutral plan (conditions, sort, page, projection) and an output for the
   `findMany` shape. The builder's methods do not change.
2. Add a second entry, `query-builder-prisma/prisma-8`, that turns the plan into calls on a Prisma 8 collection. The
   main entry stays as small as it is.
3. Read the types from the collection structurally, as for the delegate today.
4. Add version 8 to `compat/` **before** the documentation claims support.

Open questions: Prisma 8 has no `omit` and no `mode` (it has `ilike`), rejects `undefined` filters, and supports fewer
databases for now. Prisma 7 is supported until June 2028, so there is time to see whether users ask for it.

## Ideas that were considered and left out

- **A `distinct()` method**: Prisma cannot count distinct rows, so its totals would be wrong.
- **Parsing a request object into a query** (`fromRequest(req.query)`): it hides which fields a client may use. The
  validation example shows the explicit version in a few lines.
- **Escaping `%` and `_` in `search()`**: the escape character differs between databases, and Prisma offers no
  `ESCAPE`. Documented instead.

## Checklist

### Fixed in this round

- [x] 1. The unique cursor field ends every cursor sort
- [x] 2. The cursor row is fetched and removed by value
- [x] 3. Exact relation types on Prisma 5, 6 and 7, compared with Prisma's own in CI
- [x] 4. Correct strict flags in both directions
- [x] 5. One projection is sent, `omit` included
- [x] 6. `execute()` and `executeWithMeta()` throw instead of returning wrong data
- [x] 7. `null` bounds, copies from `buildArgs()`, whole numbers under `strictNumbers`
- [x] 8. Validation documented on every page that uses request values, with a tested helper
- [x] 9. `sortBy({ allowed })`
- [x] 10. `QueryInputError` with `param`
- [x] 11. Examples set a dialect, and the consequences are documented in the README, the guide, the FAQ and the demo
- [x] 12. CI fails when `src/` changes without a releasing commit. The missing fixes ship with the next release
- [x] 13. All checks run before the tag. The runbook is in CONTRIBUTING.md
- [x] 21. The release parser uses the `conventionalcommits` preset, and a test runs it on the real config
- [x] 22. The release-intent check reads reverts the way the release tool does, and a test compares them
- [x] 14. CI jobs for the package, Node 18 to 26, Prisma 5, 6 and 7 on two databases, and five frameworks
- [x] 16. The claim is corrected in the package, the README, the site and the source
- [x] 17. All cursor examples use `id`
- [x] 18. Wrong facts corrected
- [x] 19. Examples are code that the tests run. New: live demo, validation, performance, versions, migration, FAQ
- [x] 20. Titles, descriptions, social previews and structured data for each page, favicon, `llms.txt`, no index for 404
- [x] New feature: `omit()` with types
- [x] New feature: `search()` reaches to-one relations
- [x] Known limitations rewritten and published as a page of the site (`docs/known-limitations.md`)

### Not fixed

In the repository settings, for the owner:

- [ ] 15. Make the check `ci-ok` required in the branch ruleset. Until then a red pull request can be merged
- [ ] Correct the repository description on GitHub: it still names Prisma 8
- [ ] 20. Verify the site in Google Search Console and submit the sitemap. Set the repository variable
      `GOOGLE_SITE_VERIFICATION` with the code
- [ ] 20. `robots.txt` counts only at the root of a domain. It needs a repository `almamun2b.github.io`

Open work in the code:

- [ ] Prisma 8 adapter (design above). Decide after user feedback
- [ ] MySQL, MariaDB, SQL Server, CockroachDB and MongoDB are not in the compatibility suite. Their behavior is taken
      from Prisma's documentation
- [ ] Cursors on compound unique keys
- [ ] Offset pagination does not add a tie-breaker, because it does not know a unique field
- [ ] Projections in `initialArgs` and `custom({ omit })` are not reflected in the result type
- [ ] Development tools report known vulnerabilities: they come from npm inside semantic-release and from Vite inside
      VitePress, and no fixed version exists yet. The published package has no dependencies and is not affected

Limits of Prisma that are documented, not fixable here:

- [ ] A deleted cursor row gives an empty page
- [ ] `%` and `_` are wildcards in a search
- [ ] `count` and the rows are two queries, and `count` ignores `distinct`
