import { assert, describe, it } from '@effect/vitest';
import { Array, Schema } from 'effect';

import { ratingLabel, RATINGS, SnapshotRatingSchema } from '#src/features/snapshots/model/snapshot-choices.ts';

describe('Snapshot choices', () => {
  it('offers the ratings one to five, lowest first', () => {
    assert.deepStrictEqual(RATINGS, [1, 2, 3, 4, 5]);
  });

  it('offers only ratings a snapshot takes', () => {
    assert.isTrue(Array.every(RATINGS, Schema.is(SnapshotRatingSchema)));
  });

  it.each([
    {
      rating: 0,
    },
    {
      rating: 6,
    },
  ])('takes no rating of $rating', ({ rating }) => {
    assert.isFalse(Schema.is(SnapshotRatingSchema)(rating));
  });

  it('calls the control of a rating by the rating of the highest one', () => {
    assert.strictEqual(ratingLabel(3), 'Rate 3 of 5');
  });
});
