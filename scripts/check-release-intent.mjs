/**
 * Fails a pull request that changes published code without a commit that
 * releases it.
 *
 * semantic-release decides from commit types alone. Commit 9c8c553 was typed
 * `docs:` but also changed `src/`, so the fixes in it never reached npm while
 * the README already documented them. This check makes that impossible to miss.
 *
 * Usage: node scripts/check-release-intent.mjs <base-ref> [head-ref]
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Commit types that produce a release with this repo's `.releaserc.json`. */
const RELEASING = /^(feat|fix|perf)(\([^)]*\))?!?:/;
const BREAKING_HEADER = /^[a-z]+(\([^)]*\))?!:/;
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE: /m;
/**
 * A revert releases only when the body names the reverted commit, as `git revert` writes it. This is
 * the analyzer's own pattern: a hand-written `revert: ...` without that line releases nothing.
 */
const REVERT = /^(?:Revert|revert:)\s"?([\s\S]+?)"?\s*This reverts commit (\w*)\./i;

/** What ends up in the npm tarball and changes how it behaves. */
const isPublishedCode = (file) => file.startsWith('src/');

export const releases = (message) => {
  const header = message.split('\n', 1)[0] ?? '';
  return (
    RELEASING.test(header) ||
    BREAKING_HEADER.test(header) ||
    BREAKING_FOOTER.test(message) ||
    REVERT.test(message)
  );
};

/**
 * @param {{ sha: string, message: string, files: string[] }[]} commits
 * @returns the commits that change published code without releasing it
 */
export const hiddenChanges = (commits) =>
  commits.filter((c) => c.files.some(isPublishedCode) && !releases(c.message));

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

const main = () => {
  const [base, head = 'HEAD'] = process.argv.slice(2);
  if (!base) {
    console.error('Usage: node scripts/check-release-intent.mjs <base-ref> [head-ref]');
    process.exit(2);
  }
  const shas = git('rev-list', '--no-merges', `${base}..${head}`).split('\n').filter(Boolean);
  const commits = shas.map((sha) => ({
    sha,
    message: git('show', '-s', '--format=%B', sha),
    files: git('show', '--name-only', '--format=', sha).split('\n').filter(Boolean),
  }));

  const hidden = hiddenChanges(commits);
  if (hidden.length === 0) {
    console.log(`Release intent OK (${commits.length} commit(s) checked).`);
    return;
  }

  console.error('These commits change src/ but their type never releases, so npm users would not');
  console.error('get the change:\n');
  for (const { sha, message } of hidden) {
    console.error(`  ${sha.slice(0, 7)} ${message.split('\n', 1)[0]}`);
  }
  console.error('\nUse fix:, feat:, perf: or a breaking type (feat!:) for the src/ part, and keep');
  console.error('docs, tests and tooling in their own commits. For a comment-only or refactor');
  console.error('change that should still ship, fix: is the right type.');
  process.exit(1);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
