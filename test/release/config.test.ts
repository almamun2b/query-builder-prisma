import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// Runs semantic-release's own analyzer with the real .releaserc.json: the version a commit
// produces is decided there, not by commitlint or by the release-intent script.
const root = process.cwd();
const fromSemanticRelease = createRequire(join(root, 'node_modules/semantic-release/package.json'));

async function releaseType(message: string): Promise<string | null> {
  const { analyzeCommits } = await import(
    pathToFileURL(fromSemanticRelease.resolve('@semantic-release/commit-analyzer')).href
  );
  const config = JSON.parse(readFileSync(join(root, '.releaserc.json'), 'utf8'));
  return analyzeCommits(config.plugins[0][1], {
    cwd: root,
    commits: [{ hash: 'abc', message }],
    logger: { log() {} },
  });
}

describe('release config', () => {
  it.each([
    ['feat!: drop an option', 'minor'],
    ['fix(core)!: throw on bad input', 'minor'],
    ['feat!: a squashed pull request title (#17)', 'minor'],
    ['fix: x\n\nBREAKING CHANGE: y', 'minor'],
    ['feat: add an option', 'minor'],
    ['fix: a bug', 'patch'],
    ['perf: faster', 'patch'],
    ['revert: feat: add an option\n\nThis reverts commit 1234567.', 'patch'],
    ['Revert "feat: add an option"\n\nThis reverts commit 1234567.', 'patch'],
    ['docs: a page', null],
    ['build(deps): bump', null],
  ])('%j releases %s', async (message, expected) => {
    expect(await releaseType(message)).toBe(expected);
  });
});
