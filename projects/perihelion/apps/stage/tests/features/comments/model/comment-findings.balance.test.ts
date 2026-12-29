import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { reportedRules } from '#tests/helpers/comment-reports.ts';

describe('Comment findings in how a paragraph is broken', () => {
  it('reports a paragraph that ends in a stray word, and passes one whose last line is half as wide', () => {
    const found = reportedRules(
      'Plume.cpp',
      unindent`
        /**
         * The haze that hangs in the hall and under the
         * roof.
         */
        static void Rise();

        /**
         * The haze that hangs in the hall and under the
         * roof of it, and the wind that moves it.
         */
        static void Fall();
      `,
    );

    assert.deepStrictEqual(found, ['3 comment-balance']);
  });
});
