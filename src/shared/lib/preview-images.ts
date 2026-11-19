import { Array, String } from 'effect';

/**
 * Every width, in pixels, at which a preview rendition of an image can be requested.
 */
export const PREVIEW_WIDTHS: readonly number[] = [320, 384, 480, 640, 768, 800, 960, 1120, 1280, 1536, 1600, 1792, 1920, 2048];

/**
 * Preview widths offered in the gallery, capped at 1280 pixels because gallery cards are smaller than detail views.
 */
export const GALLERY_PREVIEW_WIDTHS: readonly number[] = Array.filter(PREVIEW_WIDTHS, (width) => {
  return width <= 1280;
});

/**
 * Preview width a detail or group view requests when it names none.
 */
export const DETAIL_PREVIEW_WIDTH = 960;

/**
 * Preview width a gallery card requests when it names none, since cards render as small tiles.
 */
export const GALLERY_PREVIEW_WIDTH = 480;

/**
 * Version prefix of stored previews and their saved dimensions.
 * Changing it makes Studio render fresh previews instead of reusing ones from an older rendering.
 */
export const PREVIEW_VERSION = 'v1';

/**
 * The `sizes` attribute of gallery images, matching the card widths of the gallery's responsive grid.
 */
export const GALLERY_PREVIEW_SIZES = 'auto, (max-width: 480px) calc(100vw - 46px), (max-width: 760px) calc(50vw - 29px), (max-width: 1200px) calc(50vw - 160px), (min-width: 1600px) 310px, calc(33vw - 120px)';

/**
 * The preview widths offered for a view: the gallery's smaller set, or every width for detail views.
 */
const previewWidthsFor = (view: string) => {
  if (view === 'gallery') {
    return GALLERY_PREVIEW_WIDTHS;
  }

  return PREVIEW_WIDTHS;
};

/**
 * Builds the URL of one preview rendition of an image, replacing any query on the base URL.
 */
export const previewImageUrl = (base: string, width: number, view = 'detail') => {
  return `${Array.headNonEmpty(String.split(base, '?'))}?view=${view}&width=${width}`;
};

/**
 * Builds a `srcset` listing every preview width offered for a view.
 */
export const previewSourceSet = (base: string, view = 'detail') => {
  const sources = Array.map(previewWidthsFor(view), (width) => {
    return `${previewImageUrl(base, width, view)} ${width}w`;
  });

  return Array.join(sources, ', ');
};
