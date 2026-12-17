import { Array, Match, type Option, pipe, String } from 'effect';

/**
 * What Claude may read during a task: the checkout and a scratch folder that holds the task's own files. Both are
 * absolute paths. Claude writes nothing; it answers through structured output.
 */
export interface FileAccess {
  readonly checkout: string;
  readonly scratch: string;
}

/**
 * The climbs still to make after a path segment read from the right, and the segment it keeps: `..` adds a climb, `.`
 * and an empty segment keep nothing, and any other segment is cancelled by a pending climb or kept.
 */
const readSegment = (climbs: number, segment: string): readonly [number, readonly string[]] => {
  return Match.value(segment).pipe(
    Match.withReturnType<readonly [number, readonly string[]]>(),
    Match.when('..', () => {
      return [climbs + 1, []];
    }),
    Match.whenOr('', '.', () => {
      return [climbs, []];
    }),
    Match.orElse(() => {
      if (climbs > 0) {
        return [climbs - 1, []];
      }

      return [climbs, [segment]];
    }),
  );
};

/**
 * The lexical segments of an absolute path, with `.` and `..` resolved, so a path cannot leave a folder by walking
 * up.
 */
const pathSegments = (path: string) => {
  const [, kept] = pipe(path, String.split('/'), Array.reverse, (segments) => {
    return Array.mapAccum(segments, 0, readSegment);
  });

  return pipe(kept, Array.flatten, Array.reverse);
};

/**
 * Whether two lists of path segments are the same segments.
 */
const SAME_SEGMENTS = Array.makeEquivalence(String.Equivalence);

/**
 * Whether an absolute path is the folder itself or lies inside it.
 */
const isInside = (path: string) => {
  const segments = pathSegments(path);

  return (folder: string) => {
    const prefix = pathSegments(folder);

    return pipe(path, String.startsWith('/')) && SAME_SEGMENTS(Array.take(segments, prefix.length), prefix);
  };
};

/**
 * The folder Claude may read an absolute path in: the scratch folder, which may lie inside the checkout, before the
 * checkout; none for a path outside both.
 */
export const readableRoot = ({ checkout, scratch }: FileAccess) => {
  return (path: string): Option.Option<string> => {
    return Array.findFirst([scratch, checkout], isInside(path));
  };
};
