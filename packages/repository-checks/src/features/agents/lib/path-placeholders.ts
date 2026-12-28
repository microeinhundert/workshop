import { Array, Option, pipe, String } from 'effect';

/**
 * A placeholder inside one segment of a path, for any name: `<name>` or `*`.
 */
const NAME = /<[^>]+>|\*/u;

/**
 * The segment that stands for every path below a folder.
 */
const ANY_BELOW = '**';

/**
 * Whether a segment of a path fills one with a placeholder, which stands for at least one character between what the
 * segment writes out before and after it.
 */
const isSegmentFilled = (written: string, segment: string): boolean => {
  if (!NAME.test(written)) {
    return written === segment;
  }

  const parts = String.split(written, NAME);
  const before = Array.headNonEmpty(parts);
  const after = Array.lastNonEmpty(parts);

  if (String.length(segment) <= String.length(before) + String.length(after)) {
    return false;
  }

  return pipe(segment, String.startsWith(before)) && pipe(segment, String.endsWith(after));
};

/**
 * Whether a path fills one written with placeholders, segment by segment. One with a `**` is judged up to it: some path
 * lies in the folder before it.
 */
export const isPathMatched = (written: string, path: string): boolean => {
  const segments = String.split(written, '/');
  const known = String.split(path, '/');

  const judged = Array.takeWhile(segments, (segment) => {
    return segment !== ANY_BELOW;
  });

  if (Array.length(judged) === Array.length(segments) && Array.length(known) !== Array.length(segments)) {
    return false;
  }

  return Array.every(judged, (segment, index) => {
    return Option.exists(Array.get(known, index), (name) => {
      return isSegmentFilled(segment, name);
    });
  });
};
