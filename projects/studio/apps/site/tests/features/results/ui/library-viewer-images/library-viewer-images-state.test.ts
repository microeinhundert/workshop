import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { restoredViewerImages } from '#src/features/results/ui/library-viewer-images/library-viewer-images-state.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';

/**
 * The key of the image the viewer's actions are about.
 */
const FIRST_KEY = ImageKeySchema.make('draft-first');

describe('Library viewer images state', () => {
  it('save for history neither a pending favorite nor its failure nor an open sheet or repeat dialog', () => {
    const restored = restoredViewerImages({
      choice: Option.some(true),
      favoriteFailure: Option.some('Generation not found'),
      isDetailsOpen: true,
      isRepeating: true,
      subject: Option.some(FIRST_KEY),
    });

    assert.deepStrictEqual(restored, {
      choice: Option.none(),
      favoriteFailure: Option.none(),
      isDetailsOpen: false,
      isRepeating: false,
      subject: Option.some(FIRST_KEY),
    });
  });
});
