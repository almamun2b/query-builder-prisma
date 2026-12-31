# রিলিজ গাইড

কোড লেখা থেকে npm-এ পৌঁছানো পর্যন্ত পুরো প্রক্রিয়া: কীভাবে commit করবেন, কোন workflow কী করে, ভার্সন কীভাবে ঠিক হয়,
আর কিছু আটকে গেলে কী করবেন।

## এক নজরে

**আপনি হাতে কিছু publish করেন না।** Pull request `main`-এ merge হলেই বাকিটা নিজে থেকে হয়।

```text
ব্রাঞ্চ → commit → push → Pull request → CI সবুজ → main-এ merge
                                                        │
                        ┌───────────────────────────────┼──────────────────────┐
                        ▼                               ▼                      ▼
                 Release workflow                 Docs workflow           CI workflow
          যাচাই → ভার্সন হিসাব → v* tag →       docs সাইট build →      আবার সব পরীক্ষা
             npm publish → GitHub Release        GitHub Pages deploy
```

মনে রাখার চারটা কথা:

1. **Commit message-ই ঠিক করে রিলিজ হবে কি না, আর কোন ভার্সন।**
2. **`package.json`-এর `version` হাতে বদলাবেন না।** আসল ভার্সন হলো সর্বশেষ `v*` tag (আর npm)।
3. **`npm publish` বা `npm version` কখনো হাতে চালাবেন না।**
4. **`main`-এ সরাসরি push হয় না।** সব কিছু pull request দিয়ে যায়।

## ১. রোজকার কাজের ধাপ

### ১.১ সেটআপ (একবার)

Node 22 বা তার নতুন ভার্সন লাগবে।

```bash
npm ci
```

এতে git hook-গুলোও (husky) বসে যায়।

### ১.২ নতুন ব্রাঞ্চ

```bash
git switch main
```

```bash
git pull
```

```bash
git switch -c fix/short-description
```

### ১.৩ কোড, টেস্ট, ডক

- আচরণ বদলালে টেস্ট যোগ করুন, আর `docs/behavior-contracts.md` বা `docs/known-limitations.md` আপডেট করুন।
- ব্যবহারকারীর জন্য উল্লেখযোগ্য বদল হলে `CHANGELOG.md`-এর `## [Unreleased]`-এ লিখুন।

Push করার আগে:

```bash
npm run verify
```

```bash
npm run format:check
```

`verify` চালায় lint, typecheck, test ও build। Format ভুল থাকলে `npm run format` ঠিক করে দেয়।

Pagination, search বা result type বদলালে আসল Prisma দিয়েও পরীক্ষা করুন:

```bash
npm run build
```

```bash
cd compat
```

```bash
node setup.mjs 7 sqlite
```

```bash
npm test
```

### ১.৪ Commit

```bash
git add -A
```

```bash
git commit -m "fix: keep the last row when a cursor page is empty"
```

Commit-এর নিয়ম [পরের অংশে](#২-commit-message-কীভাবে-লিখবেন)।

### ১.৫ Push ও Pull request

```bash
git push -u origin fix/short-description
```

GitHub-এ গিয়ে `main`-এর দিকে pull request খুলুন, template-টা পূরণ করুন।

### ১.৬ CI সবুজ হলে merge

সব check সবুজ হলে (বিশেষ করে `ci-ok`) **"Create a merge commit"** দিয়ে merge করুন।

## ২. Commit message কীভাবে লিখবেন

ফরম্যাট ([Conventional Commits](https://www.conventionalcommits.org/)):

```text
type(scope): ছোট বর্ণনা

বিস্তারিত (ঐচ্ছিক)

BREAKING CHANGE: কী ভাঙল আর ব্যবহারকারী কী করবে (শুধু breaking হলে)
```

`scope` ঐচ্ছিক। প্রতিটা লাইন ১০০ অক্ষরের মধ্যে রাখতে হবে, `type` ছোট হাতের হবে।

### কোন type-এ কী হয়

বর্তমান ভার্সন `0.4.0` ধরে উদাহরণ:

| Commit                                            | রিলিজ           | ভার্সন   | কখন ব্যবহার করবেন                          |
| ------------------------------------------------- | --------------- | ------- | ----------------------------------------- |
| `fix: ...`                                        | patch           | `0.4.1` | bug ঠিক করা                               |
| `perf: ...`                                       | patch           | `0.4.1` | শুধু গতি বাড়ানো                             |
| `feat: ...`                                       | minor           | `0.5.0` | নতুন ফিচার                                 |
| `feat!: ...`, `fix!: ...`, যেকোনো type-এর পরে `!` | minor (0.x-এ)   | `0.5.0` | আগের আচরণ ভাঙে                            |
| footer-এ `BREAKING CHANGE: ...`                   | minor (0.x-এ)   | `0.5.0` | আগের আচরণ ভাঙে                            |
| `docs:` `test:` `ci:` `build:`                    | **রিলিজ হয় না** | —       | ডক, টেস্ট, CI, build-এর কাজ                |
| `chore:` `refactor:` `style:`                     | **রিলিজ হয় না** | —       | যে কাজে প্যাকেজের ব্যবহারকারীর কিছু বদলায় না |

একাধিক commit থাকলে **সবচেয়ে বড়টা** জেতে। যেমন তিনটা `fix:` আর একটা `feat:` থাকলে minor রিলিজ হবে।

হিসাবটা হয় **সর্বশেষ `v*` tag-এর পর থেকে সব commit** ধরে, শুধু শেষ PR ধরে না।

### তিনটা সাবধানতা

**`src/` বদলালে অবশ্যই রিলিজ হওয়ার মতো type দিন** (`fix`, `feat`, `perf`)। আগে একবার `src/`-এর বদল `docs:` commit-এ
গিয়েছিল, ফলে README-তে লেখা ফিক্স npm-এ পৌঁছায়নি। এখন CI-এর `release-intent` check এটা আটকায়।

**Breaking হলে `BREAKING CHANGE:` footer-ও লিখুন।** `!` দিলেই রিলিজ হয়, কিন্তু footer-এর লেখাটা release notes-এ
ব্যবহারকারী দেখতে পায়।

**Revert করতে `git revert` ব্যবহার করুন।** রিলিজ হয় শুধু তখন, যখন বডিতে `This reverts commit <sha>.` থাকে, যেটা
`git revert` নিজেই লিখে দেয়। হাতে লেখা `revert: ...`-এ ওই লাইন না থাকলে **রিলিজ হবে না**, আর `src/` বদলালে
`release-intent` check PR আটকে দেবে।

```bash
git revert <sha>
```

### Merge-এর তিনটা button

| Button                             | কী হয়                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| **Create a merge commit** (পছন্দের) | প্রতিটা commit আলাদা গোনা হয়, release notes-এ আলাদা দেখায়                              |
| Rebase and merge                   | একই ফল                                                                                |
| Squash and merge                   | সব commit একটা হয়ে যায়। **PR-এর title-ই তখন commit**, তাই title-এ সঠিক type থাকতে হবে |

Squash করলে title `docs: ...` হলে ভেতরের `fix:`-গুলো হারিয়ে যেতে পারে।

## ৩. Commit করার সময় যা আপনা-আপনি চলে (git hooks)

| Hook         | কী করে                                                                      |
| ------------ | --------------------------------------------------------------------------- |
| `pre-commit` | Claude/Anthropic identity হলে আটকায়; staged ফাইলে Prettier; typecheck; lint |
| `commit-msg` | commitlint দিয়ে message-এর ফরম্যাট দেখে; Claude attribution লাইন থাকলে আটকায় |
| `pre-push`   | `npm test`                                                                  |

এগুলো শুধু আপনার কম্পিউটারে চলে। GitHub-এর ওয়েব থেকে commit করলে চলে না, তাই আসল পাহারা হলো CI।

## ৪. GitHub workflow-গুলো

তিনটা ফাইল, সব `.github/workflows/`-এ।

### ৪.১ `ci.yml` — পরীক্ষা

**কখন:** প্রতিটা pull request-এ, আর `main`-এ প্রতিটা push-এ।

| Job              | কী পরীক্ষা করে                                                     |
| ---------------- | ----------------------------------------------------------------- |
| `verify`         | Node 22 ও 24-এ format, lint, typecheck, test, build, প্যাকেজের গঠন |
| `smoke`          | তৈরি প্যাকেজ Node 18, 20, 26-এ ESM ও CommonJS দুইভাবে load হয় কি না |
| `compat`         | আসল Prisma 5, 6, 7 — SQLite ও PostgreSQL-এ                        |
| `frameworks`     | Express, Fastify, Hono, NestJS, Next.js-এর উদাহরণ                 |
| `docs`           | docs সাইট build হয় কি না, ভাঙা লিংক আছে কি না                     |
| `release-intent` | শুধু PR-এ: `src/` বদলেছে অথচ রিলিজ হওয়ার মতো commit নেই কি না       |
| `ci-ok`          | উপরের সব পাস করলে তবেই সবুজ                                        |

> **করণীয়:** GitHub → Settings → Rules → Rulesets → `main`-এর ruleset-এ `ci-ok`-কে **required status check** করুন।
> ২০২৬-১২-৩১ তারিখে দেখা অবস্থায় pull request বাধ্যতামূলক, কিন্তু কোনো check বাধ্যতামূলক না। অর্থাৎ লাল PR-ও merge
> ও রিলিজ হতে পারে।

### ৪.২ `release.yml` — npm-এ রিলিজ

**কখন:** `main`-এ push হলে (মানে merge হলে), অথবা Actions ট্যাব থেকে হাতে চালালে (`workflow_dispatch`)।

ধাপগুলো:

1. পুরো git history ও tag সহ checkout।
2. Node 24 বসানো, `npm ci` (ইচ্ছা করে cache ছাড়া)।
3. **যাচাই:** `npm run verify`, `npm run lint:package`, `node scripts/smoke.mjs`। ফেল করলে এখানেই থামে, কিছুই
   প্রকাশ হয় না।
4. `npx semantic-release`:
   1. সর্বশেষ `v*` tag-এর পর থেকে commit পড়ে।
   2. রিলিজ করার মতো কিছু না থাকলে থেমে যায় (workflow সবুজই থাকে)।
   3. নতুন ভার্সন হিসাব করে, release notes বানায়।
   4. `vX.Y.Z` tag push করে।
   5. npm-এ publish করে (provenance সহ)।
   6. GitHub Release তৈরি করে, সংশ্লিষ্ট PR ও issue-তে মন্তব্য করে।

খেয়াল করুন: Release workflow **`compat` বা `frameworks` চালায় না**, CI-এর ফলের জন্য অপেক্ষাও করে না। তাই merge-এর আগে CI
সবুজ থাকা জরুরি।

কিছুই `main`-এ ফেরত commit হয় না, তাই `package.json`-এর ভার্সন পুরোনোই দেখাবে। এটা স্বাভাবিক।

### ৪.৩ `docs.yml` — ডকুমেন্টেশন সাইট

**কখন:** `main`-এ push হলে, যদি `docs/`, `examples/`, `src/`, `package.json`, `package-lock.json` বা এই workflow
ফাইল বদলায়। হাতেও চালানো যায়।

VitePress দিয়ে build করে GitHub Pages-এ deploy করে: <https://almamun2b.github.io/query-builder-prisma/>

Docs deploy আর npm রিলিজ **আলাদা**। `docs:` commit merge করলে সাইট আপডেট হবে, কিন্তু npm রিলিজ হবে না। npm-এর পেজে যে
README দেখায়, সেটা পরের রিলিজে আপডেট হয়।

## ৫. কোন সেটিং থেকে কী হয়

| ফাইল                               | কাজ                                                               |
| ---------------------------------- | ----------------------------------------------------------------- |
| `.releaserc.json`                  | semantic-release-এর নিয়ম: কোন ব্রাঞ্চ, কোন type-এ কী, কোথায় publish |
| `commitlint.config.js`             | commit message-এর নিয়ম                                            |
| `scripts/check-release-intent.mjs` | PR-এ লুকানো `src/` বদল ধরা                                         |
| `test/release/config.test.ts`      | `.releaserc.json` ভাঙলে টেস্ট ফেল করবে                             |
| `package.json` → `files`           | npm-এ কী যায়: `dist/`, `README.md`, `LICENSE`, `package.json`     |

### npm-এর সাথে সংযোগ (কোনো token নেই)

npm "Trusted Publishing" (OIDC) ব্যবহার হয়। GitHub-এ কোনো `NPM_TOKEN` নেই। npmjs.com-এর প্যাকেজ সেটিং-এ রেপোর নাম আর
**workflow ফাইলের নাম `release.yml`** লেখা আছে। তাই:

- `release.yml`-এর নাম বদলাবেন না।
- রেপো সরালে বা নাম বদলালে npm-এর সেটিংও বদলাতে হবে।

প্রথমবার বসানোর ধাপ `CONTRIBUTING.md`-এর "One-time npm setup" অংশে আছে।

## ৬. Merge করার পর কী দেখবেন

1. **Actions** ট্যাবে "Release" ও "Docs" সবুজ কি না।
2. npm-এ ভার্সন:

   ```bash
   npm view query-builder-prisma version
   ```

   Release সবুজ হওয়ার পরও নতুন ভার্সন দেখা যেতে কয়েক মিনিট লাগতে পারে। এর মধ্যে `npm install` 404 দিলে পাঁচ-দশ
   মিনিট অপেক্ষা করুন। `0.4.0`-তে এমনই হয়েছিল।

3. GitHub-এর **Releases** পেজে নতুন রিলিজ।
4. docs সাইট খুলে দেখা।
5. **`CHANGELOG.md` আপডেট করা।** এটা আপনা-আপনি হয় না। `## [Unreleased]`-এর নাম বদলে `## [X.Y.Z] — YYYY-MM-DD` করুন
   (আসল tag আর তারিখ দিয়ে), আর `docs:` commit-সহ আরেকটা PR দিন।

## ৭. সমস্যা হলে

### "Merge করলাম, কিন্তু রিলিজ হলো না"

| কারণ                                       | সমাধান                                  |
| ------------------------------------------ | --------------------------------------- |
| Commit-গুলো `docs:`, `chore:`, `ci:` ইত্যাদি | এটাই প্রত্যাশিত                           |
| Squash merge-এ title-এর type ভুল            | একটা `fix:` বা `feat:` commit-সহ নতুন PR |
| Release workflow লাল                       | নিচের অংশ দেখুন                          |

Release log-এ `There are no relevant changes` লেখা থাকলে রিলিজ করার মতো commit পায়নি।

যে কোড `main`-এ আছে কিন্তু রিলিজ হয়নি, সেটা **পরের রিলিজে** চলে যাবে, কারণ প্যাকেজ build হয় পুরো `main` থেকে।

### Release workflow ফেল করলে

আগে দেখুন **কোন ধাপে** ফেল করেছে।

- **যাচাই ধাপে** (`Verify before anything is tagged`): কিছু প্রকাশ হয়নি। PR দিয়ে ঠিক করুন। নেটওয়ার্ক সমস্যা হলে
  Actions থেকে re-run করুন।
- **`semantic-release` ধাপে, tag push হওয়ার পরে:** tag আছে, কিন্তু npm-এ ভার্সন নেই। আবার চালালে "no relevant changes"
  বলবে। প্রথমে দেখুন:

  ```bash
  npm view query-builder-prisma versions
  ```

  - ভার্সনটা npm-এ **আছে**: tag থেকে হাতে GitHub Release বানান।
  - **নেই**: কারণ ঠিক করে যেকোনো `fix:` commit merge করুন। পরের ভার্সনে সব থাকবে, ব্যর্থ নম্বরটা ফাঁকা থাকবে। এটাই
    সহজ রাস্তা।
  - ওই নম্বরটাই দরকার হলে, npm-এ না-যাওয়া tag মুছে workflow আবার চালান। **শুধু এই একটা ক্ষেত্রেই `v*` tag মোছা যায়।**

    ```bash
    git push origin :refs/tags/vX.Y.Z
    ```

সাধারণ error:

| Error                                                   | কারণ                                                    |
| ------------------------------------------------------- | ------------------------------------------------------- |
| `OIDC token exchange ... failed`, `ENEEDAUTH`, `E404`   | npm-এর trusted publisher-এর তথ্য মিলছে না                |
| `Have you granted the id-token: write permission`       | workflow থেকে permission সরে গেছে                       |
| `E400 Cannot publish over previously published version` | ওই ভার্সন আগে কখনো publish হয়েছিল (যেমন পোড়া `1.x` নম্বর) |

### ভুল ভার্সন রিলিজ হয়ে গেলে

`npm unpublish` করবেন না: একবার ব্যবহৃত নম্বর npm আর কখনো ফেরত দেয় না। বদলে `fix:` দিয়ে নতুন ভার্সন দিন, আর দরকার হলে
পুরোনোটাকে deprecate করুন:

```bash
npm deprecate query-builder-prisma@X.Y.Z "Use X.Y.W"
```

## ৮. 1.x কেন নেই, আর স্থিতিশীল রিলিজ কীভাবে হবে

`1.0.0` ও `1.1.0` একবার publish হয়ে unpublish হয়েছিল, তাই ওই নম্বর আর ব্যবহার করা যাবে না। এজন্য 0.x চলাকালে breaking
change-ও **minor** রিলিজ হয় (`.releaserc.json`-এর `releaseRules`)।

স্থিতিশীল রিলিজে যেতে হলে সরাসরি **`2.0.0`** করতে হবে:

1. `.releaserc.json` থেকে `releaseRules` সরান।
2. Breaking commit-এর **আগের** commit-এ একটা বেড়া tag দিন:

   ```bash
   git push origin <breaking-commit>~1:refs/tags/v1.0.0
   ```

3. Actions থেকে Release workflow হাতে চালান। `v1.0.0` থেকে breaking change হিসাব হয়ে `2.0.0` বেরোবে।

এটা একবারের কাজ, আর ভুল হলে ফেরানো কঠিন। করার আগে `AGENTS.md`-এর একই অংশটা পড়ে নিন।

## ৯. যা কখনো করবেন না

- হাতে `npm publish` বা `npm version`
- `package.json`-এর ভার্সন হাতে বদলানো
- npm-এ থাকা ভার্সনের `v*` tag মোছা (সব tag হারালে পরের রিলিজ `1.0.0` হিসাব করবে, আর npm তা ফিরিয়ে দেবে)
- `release.yml`-এর নাম বদলানো
- `npm unpublish`
- CI লাল থাকা অবস্থায় merge
