import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { groupsCount, pageGroups } from '#src/features/generations/model/group-folders.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { groupCard, imageCard } from '#tests/helpers/listing-cards.ts';

describe('Group folders', () => {
  it('shows the group cards of a page in its order, leaving out single images', () => {
    const groups = pageGroups({
      generations: [groupCard('later'), imageCard('job'), groupCard('earlier')],
      nextCursor: Option.none(),
      previousCursor: Option.none(),
    });

    assert.deepStrictEqual(
      Array.map(groups, (group) => {
        return group.requestId;
      }),
      ['later', 'earlier'],
    );
  });

  it('counts the groups of the last page', () => {
    assert.strictEqual(
      groupsCount({
        generations: [groupCard('group')],
        nextCursor: Option.none(),
        previousCursor: Option.none(),
      }),
      '1 group',
    );
  });

  it('says more groups follow a page with a cursor', () => {
    assert.strictEqual(
      groupsCount({
        generations: [groupCard('a'), groupCard('b')],
        nextCursor: Option.some(ListingCursorSchema.make('next')),
        previousCursor: Option.none(),
      }),
      '2 groups · more below',
    );
  });
});
