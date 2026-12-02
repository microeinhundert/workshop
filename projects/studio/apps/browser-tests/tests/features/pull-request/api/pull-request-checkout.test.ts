import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Option } from 'effect';

import { isCheckoutOf, mergedCommit } from '#src/features/pull-request/api/pull-request-checkout.ts';

/**
 * The head commit of the pull request under test.
 */
const HEAD_COMMIT = 'a1b2c3d';

describe('Pull request checkout', () => {
  it('accepts a checkout of the pull request head', () => {
    assert.isTrue(
      isCheckoutOf(
        {
          head: HEAD_COMMIT,
          mergedHead: Option.none(),
        },
        HEAD_COMMIT,
      ),
    );
  });

  it("accepts GitHub's merge commit of the pull request, whose second parent is its head", () => {
    assert.isTrue(
      isCheckoutOf(
        {
          head: 'f00d123',
          mergedHead: Option.some(HEAD_COMMIT),
        },
        HEAD_COMMIT,
      ),
    );
  });

  it('refuses a checkout of another commit', () => {
    assert.isFalse(
      isCheckoutOf(
        {
          head: 'f00d123',
          mergedHead: Option.some('0ther99'),
        },
        HEAD_COMMIT,
      ),
    );
  });

  it('reads the merged commit from the raw object of a merge commit', () => {
    assertSome(mergedCommit(`tree 4b825dc\nparent base111\nparent ${HEAD_COMMIT}\nauthor GitHub\n\nMerge`), HEAD_COMMIT);
  });

  it('reads no merged commit from a commit with one parent', () => {
    assertNone(mergedCommit('tree 4b825dc\nparent base111\nauthor Someone\n\nA change'));
  });
});
