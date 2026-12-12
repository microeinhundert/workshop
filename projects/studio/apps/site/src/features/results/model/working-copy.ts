import type { PreviewRequest, PreviewSpec } from '#src/features/results/model/preview-spec.ts';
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
 * Whether a preview is rendered from the working copy instead of the original: the original is wider than the working
 * copy and the preview is narrower than it, so the working copy holds every pixel the preview needs.
 */
export const rendersFromWorkingCopy = (original: Dimensions, spec: PreviewSpec) => {
  return original.width > WORKING_COPY_WIDTH && spec.width < WORKING_COPY_WIDTH;
};
