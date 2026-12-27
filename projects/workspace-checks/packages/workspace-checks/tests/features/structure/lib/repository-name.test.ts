import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { repositoryNameViolations } from '#src/features/structure/lib/repository-name.ts';

/**
 * The repository's name, which one file may hold.
 */
const REPOSITORY = {
  name: 'harbor',
  places: [{ file: 'docs/tracker.md', reason: 'the tracker commands name the repository' }],
};

describe('repository name', () => {
  it("reports the repository's name outside its listed places, and nothing without a repository name", () => {
    const files = [
      { path: 'docs/tracker.md', text: 'gh api repos/owner/harbor' },
      { path: 'README.md', text: '# Harbor' },
    ];

    assert.deepStrictEqual(
      Array.map(repositoryNameViolations(files, REPOSITORY, 'checks.json'), ({ subject }) => {
        return subject;
      }),
      ['README.md'],
    );

    assert.deepStrictEqual(repositoryNameViolations(files, undefined, 'checks.json'), []);
  });
});
