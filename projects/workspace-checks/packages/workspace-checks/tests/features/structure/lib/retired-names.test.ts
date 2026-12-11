import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { repositoryNameViolations, retiredNameViolations } from '#src/features/structure/lib/retired-names.ts';

/**
 * One retired name, allowed in one project's folder.
 */
const RETIRED = [
  {
    allowedIn: ['projects/atlas/'],
    name: '@old/',
  },
];

/**
 * The repository's name, which one file may hold.
 */
const REPOSITORY = {
  name: 'harbor',
  places: [{ file: 'docs/tracker.md', reason: 'the tracker commands name the repository' }],
};

describe('retired names', () => {
  it('reports a retired name outside the folders where it still names something', () => {
    const violations = retiredNameViolations(
      [
        { path: 'packages/kit/src/kit.ts', text: "import '@old/ui';" },
        { path: 'projects/atlas/deploy.md', text: '@old/ stays the deployed name' },
      ],
      RETIRED,
    );

    assert.deepStrictEqual(violations, [
      {
        fix: 'Use the name that replaced it.',
        message: 'packages/kit/src/kit.ts:1 holds the retired name "@old/".',
        subject: 'packages/kit/src/kit.ts holds @old/',
      },
    ]);
  });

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
