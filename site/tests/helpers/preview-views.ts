import type { PreviewViewSchema } from '@/features/results/model/preview-policy';
import { GALLERY_PREVIEW_WIDTHS, PREVIEW_WIDTHS } from '@/shared/lib/preview-images';

/**
 * The widths offered for a view.
 */
export const offeredWidths = (view: typeof PreviewViewSchema.Type) => {
  if (view === 'gallery') {
    return GALLERY_PREVIEW_WIDTHS;
  }

  return PREVIEW_WIDTHS;
};
