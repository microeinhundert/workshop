import { Array, pipe, String } from 'effect';

/**
 * A marker's name: lower-case words joined by hyphens (`node-only`, `public-surface`).
 */
const MARKER_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

/**
 * A character a name may go on with, so that `// @node-only-ish` does not carry the marker `node-only`.
 */
const NAME_CHARACTER = /^[A-Za-z0-9_-]/u;

/**
 * Whether a text is a marker's name.
 */
export const isMarkerName = (marker: string) => {
  return MARKER_NAME.test(marker);
};

/**
 * Whether a text carries a marker: one of its lines starts `// @<marker>`, and the name ends there (the line ends, or
 * goes on with anything but a further character of a name, as in `// @node-only: <why>`). A marker quoted inside a
 * line does not count.
 */
export const carriesMarker = (text: string, marker: string) => {
  const start = `// @${marker}`;

  return pipe(
    String.split(text, '\n'),
    Array.some((line) => {
      return pipe(line, String.startsWith(start)) && !NAME_CHARACTER.test(pipe(line, String.slice(start.length)));
    }),
  );
};
