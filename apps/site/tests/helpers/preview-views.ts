import { PREVIEW_VIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';
import type { PreviewViewSchema } from '#src/shared/model/preview-view.ts';

/**
 * The widths offered for a view.
 */
export const offeredWidths = (view: typeof PreviewViewSchema.Type) => {
  return PREVIEW_VIEW_WIDTHS.get(view).widths;
};
