import { Array } from 'effect';

import type { PreviewRequest } from '#src/features/results/model/preview-spec.ts';
import { WORKING_COPY_REQUEST } from '#src/features/results/model/working-copy.ts';
import { PREVIEW_VERSION, TILE_PREVIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';

/**
 * The widest detail preview, which the viewer shows on a dense desktop screen.
 */
const DENSE_DETAIL_REQUEST: PreviewRequest = {
  version: PREVIEW_VERSION,
  view: 'detail',
  width: 2048,
};

/**
 * The tile previews of the library, at every tile width.
 */
const TILE_REQUESTS = Array.map(TILE_PREVIEW_WIDTHS, (width): PreviewRequest => {
  return {
    version: PREVIEW_VERSION,
    view: 'tile',
    width,
  };
});

/**
 * The previews rendered as soon as a result is stored, so the library and the viewer find them cached: the working
 * copy first, since the tiles are rendered from it, then the widest detail preview and the tiles.
 */
export const STANDARD_PREVIEW_REQUESTS: readonly [PreviewRequest, ...PreviewRequest[]] = [WORKING_COPY_REQUEST, DENSE_DETAIL_REQUEST, ...TILE_REQUESTS];
