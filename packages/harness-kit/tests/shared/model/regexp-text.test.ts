import { assert, describe, it } from '@effect/vitest';
import { Array, Result, Schema } from 'effect';

import { BRANCH_NAME_CONSTRUCTOR } from '#src/features/git/lib/branch-name-policy.ts';
import { PUSH_TARGET_CONSTRUCTOR } from '#src/features/git/lib/push-target-policy.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * Decodes a regular expression as a configuration writes it.
 */
const decodeRegExpText = Schema.decodeUnknownResult(RegExpTextSchema);

describe('RegExpTextSchema', () => {
  it('reads a regular expression that compiles and refuses one that does not, or an empty one', () => {
    assert.deepStrictEqual(
      Array.map(['^release-', '(', ''], (text) => {
        return Result.isSuccess(decodeRegExpText(text));
      }),
      [true, false, false],
    );
  });

  it('makes the options of the git guards invalid when a pattern of theirs does not compile', () => {
    const refused = [
      BRANCH_NAME_CONSTRUCTOR.requireRule({
        slugPattern: '(',
      }),
      BRANCH_NAME_CONSTRUCTOR.requireRule({
        exempt: ['^release-', '['],
      }),
      BRANCH_NAME_CONSTRUCTOR.requireRule({
        copies: {
          worktreeSuffix: '-[0-9+$',
        },
      }),
      PUSH_TARGET_CONSTRUCTOR.requireRule({
        pullRequestHead: {
          keyPattern: '^(',
        },
      }),
    ];

    assert.deepStrictEqual(Array.map(refused, Result.isFailure), [true, true, true, true]);
    assert.isTrue(Result.isSuccess(BRANCH_NAME_CONSTRUCTOR.requireRule({})));
  });
});
