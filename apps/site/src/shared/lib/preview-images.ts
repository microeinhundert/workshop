import { Array, Function, Match, String } from 'effect';

/**
 * Every width, in pixels, at which a detail preview of an image can be requested: three widths a phone, a laptop and a
 * dense desktop screen each pick one of, so that every rendition is rendered once and shared.
 */
export const DETAIL_PREVIEW_WIDTHS: readonly number[] = [960, 1600, 2048];

/**
 * Every width, in pixels, at which a tile preview can be requested: one for plain and one for dense screens, because
 * library tiles, folder covers and thumbnails are drawn small.
 */
export const TILE_PREVIEW_WIDTHS: readonly number[] = [320, 640];

/**
 * Preview width a detail or group view requests when it names none.
 */
export const DETAIL_PREVIEW_WIDTH = 960;

/**
 * Preview width a tile requests when it names none: the one dense screens draw tiles from.
 */
export const TILE_PREVIEW_WIDTH = 640;

/**
 * Version prefix of stored previews and their saved dimensions, also named by every preview URL.
 * Changing it makes Studio render fresh previews under new URLs instead of reusing ones from an older rendering.
 */
export const PREVIEW_VERSION = 'v1';

/**
 * The preview widths offered for a view: the tile widths, or the detail widths for detail views.
 */
const previewWidthsFor = (view: string) => {
  return Match.value(view).pipe(Match.when('tile', Function.constant(TILE_PREVIEW_WIDTHS)), Match.orElse(Function.constant(DETAIL_PREVIEW_WIDTHS)));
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
