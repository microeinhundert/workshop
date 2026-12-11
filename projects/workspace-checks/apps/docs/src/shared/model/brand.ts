import { markFavicon } from '@microeinhundert/docs/shared/model/brand.ts';

/**
 * The strokes of the workspace-checks mark, in a 24 by 24 box: three workspaces as squares in a grid, and a check mark
 * in the fourth place. Drawn in one colour, it still reads at 16 px.
 */
export const MARK_PATHS: readonly string[] = ['M3.5 3.5h7v7h-7z', 'M13.5 3.5h7v7h-7z', 'M3.5 13.5h7v7h-7z', 'm13.5 17 2.5 2.75 4.5-5.25'];

/**
 * The width of the mark's strokes, in the units of its 24 by 24 box.
 */
export const MARK_STROKE_WIDTH = 2;

/**
 * The mark as the site's favicon: the accent teal, lighter where the browser's chrome is dark.
 */
export const FAVICON_SVG = markFavicon({
  accent: '#0b6b60',
  accentOnDark: '#5fd4c2',
  paths: MARK_PATHS,
  strokeWidth: MARK_STROKE_WIDTH,
});
