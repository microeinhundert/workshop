import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

/**
 * The two strokes of the harness-kit mark, in a 24 by 24 box: a hexagon, the kit, open at its upper right, and a check
 * that leaves through the opening. Drawn in one colour, it still reads at 16 px.
 */
export const MARK_PATHS: readonly string[] = ['M16.6 5.1 12 2.5 3.75 7.25v9.5L12 21.5l8.25-4.75V11', 'm7.75 12 3.25 3.25 9.5-9.75'];

/**
 * The width of the mark's strokes, in the units of its 24 by 24 box.
 */
export const MARK_STROKE_WIDTH = 2.25;

/**
 * The mark as the site's favicon: the accent teal, lighter where the browser's chrome is dark.
 */
export const FAVICON_SVG = Array.join(
  [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#0a7166" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.25">',
    unindent`
      <style>
        @media (prefers-color-scheme: dark) {
          svg {
            stroke: #5ad8c3;
          }
        }
      </style>
    `,
    ...Array.map(MARK_PATHS, (path) => {
      return `<path d="${path}"/>`;
    }),
    '</svg>',
  ],
  '',
);
