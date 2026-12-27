import { assert, describe, it } from '@effect/vitest';

import { retiredNameViolations } from '#src/features/structure/lib/retired-names.ts';

/**
 * One retired name, allowed in one project's folder.
 */
const RETIRED = [
  {
    allowedIn: ['projects/atlas/'],
    name: '@old/',
  },
];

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
});
