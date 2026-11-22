import { Function, Match } from 'effect';

import type { PreviewViewSchema } from '#src/features/results/model/preview-spec.ts';
import { GALLERY_PREVIEW_WIDTHS, PREVIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';

/**
 * The widths offered for a view.
 */
export const offeredWidths = (view: typeof PreviewViewSchema.Type) => {
  return Match.value(view).pipe(Match.when('detail', Function.constant(PREVIEW_WIDTHS)), Match.when('gallery', Function.constant(GALLERY_PREVIEW_WIDTHS)), Match.exhaustive);
};
