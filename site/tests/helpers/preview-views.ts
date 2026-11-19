import { Schema } from 'effect';

import { GALLERY_PREVIEW_WIDTHS, PREVIEW_WIDTHS } from '@/shared/lib/preview-images';

/**
 * The views a preview can be requested for.
 */
export const View = Schema.Literals(['detail', 'gallery']);

/**
 * The widths offered for a view.
 */
export const offeredWidths = (view: typeof View.Type) => {
  if (view === 'gallery') {
    return GALLERY_PREVIEW_WIDTHS;
  }

  return PREVIEW_WIDTHS;
};
