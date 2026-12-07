import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { preferEffectMatch } from '#src/app/lint/prefer-effect-match.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The ids of the messages that reject a branch on a literal, each of which has to name both rewrites the rule accepts.
 */
const BRANCH_MESSAGES = ['preferMatch', 'preferMatchStatement', 'preferTwoWay'];

describe('house/prefer-effect-match messages', () => {
  Array.forEach(BRANCH_MESSAGES, (id) => {
    it(`names the Match rewrite and the early-return rewrite in ${id}, each with its shape`, () => {
      const message = messageOf(preferEffectMatch, id);

      assert.include(message, 'Match.value(x).pipe(Match.when(');
      assert.include(message, 'Match.exhaustive');
      assert.include(message, 'if (x !== literal) { return otherwise; } return onMatch;');
    });
  });
});
