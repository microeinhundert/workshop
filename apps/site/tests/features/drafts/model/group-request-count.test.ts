import { assert, describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';

import { COUNT_RANGE_MESSAGE, GroupRequestCountSchema, MAX_GROUP_REQUEST_COUNT } from '#src/features/drafts/model/group-request-count.ts';
import { checkMessage } from '#src/shared/model/check-message.ts';

/**
 * Why a count is refused, with the fallback for a value that is no whole number.
 */
const countRefusal = checkMessage(GroupRequestCountSchema, 'Enter a whole number of images.');

describe('Group request count', () => {
  it.prop(
    'accepts every count from one to the request limit',
    {
      count: GroupRequestCountSchema,
    },
    ({ count }) => {
      return Option.isNone(countRefusal(count));
    },
  );

  it.prop(
    'refuses a whole number above the request limit with the range it allows',
    {
      count: Schema.Int.check(Schema.isGreaterThan(MAX_GROUP_REQUEST_COUNT)),
    },
    ({ count }) => {
      return Option.contains(countRefusal(count), COUNT_RANGE_MESSAGE);
    },
  );

  it.prop(
    'refuses a whole number below one with the range it allows',
    {
      count: Schema.Int.check(Schema.isLessThan(1)),
    },
    ({ count }) => {
      return Option.contains(countRefusal(count), COUNT_RANGE_MESSAGE);
    },
  );

  it('refuses a count that is no whole number with the fallback', () => {
    assert.deepStrictEqual(countRefusal(2.5), Option.some('Enter a whole number of images.'));
  });
});
