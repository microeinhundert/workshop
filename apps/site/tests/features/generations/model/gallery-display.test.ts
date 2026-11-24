import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isEmptyCollection } from '#src/features/generations/model/gallery-display.ts';
import { imageCard } from '#tests/helpers/gallery-cards.ts';

describe('Gallery display', () => {
  it('shows the placeholder of a page that lists nothing', () => {
    assert.isTrue(
      isEmptyCollection({
        generations: [],
        nextCursor: Option.none(),
      }),
    );
  });

  it('shows the listing of a page with an image', () => {
    assert.isFalse(
      isEmptyCollection({
        generations: [imageCard('job')],
        nextCursor: Option.none(),
      }),
    );
  });
});
