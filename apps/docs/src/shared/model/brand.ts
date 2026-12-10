import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

/**
 * What a project gives for the mark that is its site's favicon: the strokes of the mark in a 24 by 24 box and their
 * width, the accent they are drawn in, and the lighter accent for a browser whose chrome is dark.
 */
export interface MarkFavicon {
  readonly accent: string;
  readonly accentOnDark: string;
  readonly paths: readonly string[];
  readonly strokeWidth: number;
}

/**
 * The mark as an SVG favicon: its strokes in one colour, lighter where the browser's chrome is dark.
 */
export const markFavicon = ({ accent, accentOnDark, paths, strokeWidth }: MarkFavicon) => {
  return Array.join(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${accent}" stroke-linecap="round" stroke-linejoin="round" stroke-width="${strokeWidth}">`,
      unindent`
        <style>
          @media (prefers-color-scheme: dark) {
            svg {
              stroke: ${accentOnDark};
            }
          }
        </style>
      `,
      ...Array.map(paths, (path) => {
        return `<path d="${path}"/>`;
      }),
      '</svg>',
    ],
    '',
  );
};
