import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { groupImages } from '#src/features/results/model/group-images.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';

describe('Group images', () => {
  it('shows every member that was not deleted under the group prompt', () => {
    const group = finishedGroup(generationRef('draft', 'group'));

    const images = groupImages({
      ...group,
      items: [
        ...group.items,
        {
          draftId: group.draftId,
          error: Option.none(),
          index: 2,
          requestId: RequestIdSchema.make('deleted'),
          status: 'Deleted',
        },
      ],
    });

    assert.deepStrictEqual(
      Array.map(images, (image) => {
        return [image.favorite.requestId, image.caption];
      }),
      [['member', 'A saved composition']],
    );
  });
});
