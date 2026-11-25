import { Function, Match } from 'effect';

import type { PreviewViewSchema } from '#src/features/results/model/preview-spec.ts';
import { DETAIL_PREVIEW_WIDTHS, TILE_PREVIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';

/**
 * The widths offered for a view.
 */
export const offeredWidths = (view: typeof PreviewViewSchema.Type) => {
  return Match.value(view).pipe(Match.when('detail', Function.constant(DETAIL_PREVIEW_WIDTHS)), Match.when('tile', Function.constant(TILE_PREVIEW_WIDTHS)), Match.exhaustive);
};
