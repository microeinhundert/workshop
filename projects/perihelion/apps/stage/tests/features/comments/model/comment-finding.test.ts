import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { type CommentFinding, type CommentRule, findingAmong } from '#src/features/comments/model/comment-finding.ts';

/**
 * A finding of the given rule at the last of a comment's three lines, 10 to 12.
 */
const finding = (rule: CommentRule): CommentFinding => {
  return {
    fixable: Option.some({
      first: 10,
      last: 12,
    }),
    line: 12,
    lines: [12],
    message: 'wrong',
    rule,
  };
};

describe('A finding among changes', () => {
  it('leaves the balance of a comment changed in part alone, since `--fix` leaves the comment too', () => {
    const changes = [
      {
        first: 12,
        last: 14,
      },
    ];

    assert.isTrue(Option.isNone(findingAmong(changes)(finding('comment-balance'))));
    assert.isTrue(Option.isSome(findingAmong(changes)(finding('comment-width'))));
  });

  it('holds a comment that is new to its balance', () => {
    const changes = [
      {
        first: 9,
        last: 14,
      },
    ];

    assert.deepStrictEqual(findingAmong(changes)(finding('comment-balance')), Option.some(finding('comment-balance')));
  });
});
