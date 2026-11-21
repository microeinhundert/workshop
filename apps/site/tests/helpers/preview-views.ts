import { GALLERY_PREVIEW_WIDTHS, PREVIEW_WIDTHS } from '@studio/shared/lib/preview-images.ts';

import type { PreviewViewSchema } from '#src/features/results/model/preview-spec.ts';

/**
 * The widths offered for a view.
 */
export const offeredWidths = (view: typeof PreviewViewSchema.Type) => {
  if (view === 'gallery') {
    return GALLERY_PREVIEW_WIDTHS;
  }

  return PREVIEW_WIDTHS;
};
