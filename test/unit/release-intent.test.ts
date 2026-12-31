import { describe, expect, it } from 'vitest';
// @ts-expect-error - plain Node script without type declarations
import { hiddenChanges, releases } from '../../scripts/check-release-intent.mjs';

const commit = (message: string, ...files: string[]) => ({ sha: 'abc', message, files });

describe('check-release-intent', () => {
  it('flags src/ changes hidden in a commit type that never releases', () => {
    const docs = commit('docs: fix the README', 'README.md', 'src/core/pagination.ts');
    const refactor = commit('refactor(core): split', 'src/core/errors.ts');
    expect(hiddenChanges([docs, refactor])).toEqual([docs, refactor]);
  });

  it('accepts releasing types and changes outside src/', () => {
    expect(
      hiddenChanges([
        commit('fix: cursor', 'src/core/pagination.ts'),
        commit('feat(core)!: throw', 'src/core/query-builder.ts'),
        commit('docs: typo', 'README.md'),
      ]),
    ).toEqual([]);
  });

  it('reads breaking markers wherever Conventional Commits allows them', () => {
    expect(releases('refactor!: drop it')).toBe(true);
    expect(releases('refactor: drop it\n\nBREAKING CHANGE: gone')).toBe(true);
    expect(releases('Revert "fix: cursor"\n\nThis reverts commit 1234567.')).toBe(true);
    expect(releases('Revert "fix: cursor"')).toBe(false); // the release tool ignores it too
    expect(releases('docs: mention a breaking change')).toBe(false);
  });
});
