import { Effect } from 'effect';

import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import { generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { studio, type StudioOptions } from '#tests/helpers/studio-fixture.ts';

/**
 * Preview route of a generation with an optional query.
 */
export const previewPath = (ref: WireRef, query = '') => {
  return generationPath('image', ref) + query;
};

/**
 * Query parameter naming the preview version Studio renders.
 */
export const CURRENT_VERSION = `version=${PREVIEW_VERSION}`;

/**
 * Query of a preview at the smallest supported width, without a view.
 */
export const NARROW_PREVIEW = `?width=960&${CURRENT_VERSION}`;

/**
 * Completes a generation, by default with a small result.
 */
export const completedStudio = Effect.fn('completedStudio')(function* (options: StudioOptions = {}) {
  const fixture = yield* studio(options);
  const { ref } = yield* fixture.completed;

  return {
    fixture,
    ref,
  };
});
