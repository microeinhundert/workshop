import { markFavicon } from '@microeinhundert/docs/shared/model/brand.ts';

/**
 * The strokes of the release-kit mark, in a 24 by 24 box: a lower lane, an upper lane, and a release that leaves the
 * lower lane and climbs into the upper one, its arrow pointing along it: a promotion. Drawn in one colour, it still reads
 * at 16 px.
 */
export const MARK_PATHS: readonly string[] = ['M3 19.5h18', 'M14 4.5h7', 'M6.5 19.5V11a6.5 6.5 0 0 1 6.5-6.5h2', 'm12.5 1.75 2.75 2.75-2.75 2.75'];

/**
 * The width of the mark's strokes, in the units of its 24 by 24 box.
 */
export const MARK_STROKE_WIDTH = 2.25;

/**
 * The mark as the site's favicon: the accent amber, lighter where the browser's chrome is dark.
 */
export const FAVICON_SVG = markFavicon({
  accent: '#9a4a07',
  accentOnDark: '#f8b458',
  paths: MARK_PATHS,
  strokeWidth: MARK_STROKE_WIDTH,
});
