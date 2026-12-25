import { markFavicon } from '@microeinhundert/docs';

/**
 * The strokes of the Perihelion mark, in a 24 by 24 box: a beam that opens from a head at the top, and the pool of
 * light it leaves on the deck. Drawn in one colour, it still reads at 16 px.
 */
export const MARK_PATHS: readonly string[] = ['M12 2.75 4.75 18.25', 'm12 2.75 7.25 15.5', 'M4.75 18.25c0 1.6 3.25 2.75 7.25 2.75s7.25-1.15 7.25-2.75-3.25-2.75-7.25-2.75-7.25 1.15-7.25 2.75z'];

/**
 * The width of the mark's strokes, in the units of its 24 by 24 box.
 */
export const MARK_STROKE_WIDTH = 2;

/**
 * The mark as the site's favicon: the show's magenta, lighter where the browser's chrome is dark.
 */
export const FAVICON_SVG = markFavicon({
  accent: '#a8124f',
  accentOnDark: '#ff6aa9',
  paths: MARK_PATHS,
  strokeWidth: MARK_STROKE_WIDTH,
});
