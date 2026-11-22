import { Array, Function, Match, String } from 'effect';

/**
 * Every width, in pixels, at which a preview rendition of an image can be requested: steps of about 1.3 to 1.5, so
 * that devices share a few renditions, each rendered once, rather than spreading across many.
 */
export const PREVIEW_WIDTHS: readonly number[] = [320, 480, 640, 960, 1280, 1600, 2048];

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
 * Version prefix of stored previews and their saved dimensions, also named by every preview URL.
 * Changing it makes Studio render fresh previews under new URLs instead of reusing ones from an older rendering.
 */
export const PREVIEW_VERSION = 'v1';

/**
 * The preview widths offered for a view: the gallery's smaller set, or every width for detail views.
 */
const previewWidthsFor = (view: string) => {
  return Match.value(view).pipe(Match.when('gallery', Function.constant(GALLERY_PREVIEW_WIDTHS)), Match.orElse(Function.constant(PREVIEW_WIDTHS)));
};

/**
 * Builds the URL of one preview rendition of an image at the current preview version, replacing any query on the base
 * URL.
 */
export const previewImageUrl = (base: string, width: number, view = 'detail') => {
  return `${Array.headNonEmpty(String.split(base, '?'))}?view=${view}&width=${width}&version=${PREVIEW_VERSION}`;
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
