import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { groupCoverImages } from '#src/features/results/model/group-cover.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A member of a group.
 */
type GroupMember = (typeof GroupStateSchema.Type)['items'][number];

/**
 * A member of a group at the position, in the status, without a preview.
 */
const member = (index: number, status: GroupMember['status']): GroupMember => {
  return {
    draftId: DraftIdSchema.make('draft'),
    error: Option.none(),
    index,
    requestId: RequestIdSchema.make(`member-${index}`),
    status,
  };
};

/**
 * A member of a group at the position, in the status, with its preview.
 */
const previewed = (index: number, status: GroupMember['status']): GroupMember => {
  return {
    ...member(index, status),
    imageUrl: `/preview/${index}`,
  };
};

describe('Group cover', () => {
  it('shows the newest four finished previews, newest first', () => {
    const items = Array.map(Array.range(1, 6), (index) => {
      return previewed(index, 'Ready');
    });

    assert.deepStrictEqual(
      groupCoverImages({
        items,
      }),
      ['/preview/6', '/preview/5', '/preview/4', '/preview/3'],
    );
  });

  it('leaves out members that are generating or deleted', () => {
    const items = [previewed(1, 'Ready'), member(2, 'Generating'), previewed(3, 'Deleted')];

    assert.deepStrictEqual(
      groupCoverImages({
        items,
      }),
      ['/preview/1'],
    );
  });

  it('shows nothing while no image is ready', () => {
    assert.deepStrictEqual(
      groupCoverImages({
        items: [member(1, 'Generating')],
      }),
      [],
    );
  });
});
