import { Match, Number } from 'effect';

import type { PreviewRequest, PreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { tileCrop } from '#src/features/results/model/tile-crop.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * The width of the working copy: wide enough that every narrower preview can be rendered from it.
 */
const WORKING_COPY_WIDTH = 1600;

/**
 * The working copy of an original: the detail preview that narrower previews are rendered from, because decoding it
 * costs a fraction of decoding a large original again.
 */
export const WORKING_COPY_REQUEST: PreviewRequest = {
  version: PREVIEW_VERSION,
  view: 'detail',
  width: WORKING_COPY_WIDTH,
};

/**
 * The dimensions of an original's working copy: the original scaled down to the working copy's width.
 */
const workingCopySize = (original: Dimensions): Dimensions => {
  return {
    height: Math.round((original.height * WORKING_COPY_WIDTH) / original.width),
    width: WORKING_COPY_WIDTH,
  };
};

/**
 * The widest a preview's view can be rendered from an image of the given size: the image's width, or the width of its
 * tile crop.
 */
const renderableWidth = (size: Dimensions, view: PreviewSpec['view']) => {
  return Match.value(view).pipe(
    Match.when('detail', () => {
      return size.width;
    }),
    Match.when('tile', () => {
      return tileCrop(size).width;
    }),
    Match.exhaustive,
  );
};

/**
 * Whether a preview is rendered from the working copy instead of the original: the original is wider than the working
 * copy, the preview is narrower than it, and the working copy still holds every pixel the preview shows, which a tile
 * of a very wide original may not.
 */
export const rendersFromWorkingCopy = (original: Dimensions, spec: PreviewSpec) => {
  if (original.width <= WORKING_COPY_WIDTH || spec.width >= WORKING_COPY_WIDTH) {
    return false;
  }

  const needed = Number.min(spec.width, renderableWidth(original, spec.view));

  return renderableWidth(workingCopySize(original), spec.view) >= needed;
};
