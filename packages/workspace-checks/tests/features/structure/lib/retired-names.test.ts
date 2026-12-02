import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { nameViolations } from '#src/features/structure/lib/retired-names.ts';

/**
 * Name lists with one retired name and the repository's name, which one file may hold.
 */
const LISTS = {
  consumptionPoints: [],
  repository: {
    name: 'harbor',
    places: [{ file: 'docs/tracker.md', reason: 'the tracker commands name the repository' }],
  },
  retired: [
    {
      allowedIn: ['projects/atlas/'],
      name: '@old/',
    },
  ],
};

describe('retired names', () => {
  it('reports a retired name outside the folders where it still names something', () => {
    const violations = nameViolations(
      [
        { path: 'packages/kit/src/kit.ts', text: "import '@old/ui';" },
        { path: 'projects/atlas/deploy.md', text: '@old/ stays the deployed name' },
      ],
      LISTS,
    );

    assert.deepStrictEqual(violations, [
      {
        check: 'retired-name',
        message: 'packages/kit/src/kit.ts:1 holds the retired name "@old/": use the name that replaced it',
        subject: 'packages/kit/src/kit.ts holds @old/',
      },
    ]);
  });

  it("reports the repository's name outside its listed places", () => {
    const violations = nameViolations(
      [
        { path: 'docs/tracker.md', text: 'gh api repos/owner/harbor' },
        { path: 'README.md', text: '# Harbor' },
      ],
      LISTS,
    );

    assert.deepStrictEqual(
      Array.map(violations, ({ check, subject }) => {
        return [check, subject];
      }),
      [['repository-name', 'README.md']],
    );
  });
});
