import { Array, Match, pipe, String } from 'effect';

/**
 * A file a command or a tool would change: its absolute path, how it is changed (`a > redirection`, `cp`), and whether
 * it is removed or moved away.
 */
export interface FileWrite {
  readonly form: string;
  readonly path: string;
  readonly removal: boolean;
}

/**
 * The climbs still to make and the segment a plain path segment keeps: a pending climb cancels it.
 */
const climbsBefore = (climbs: number, segment: string): readonly [number, readonly string[]] => {
  if (climbs > 0) {
    return [climbs - 1, []];
  }

  return [climbs, [segment]];
};

/**
 * The climbs still to make and the segment a path segment keeps, read from the right: `..` adds a climb, `.` and an
 * empty segment keep nothing, and any other segment is cancelled by a pending climb or kept.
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
      return climbsBefore(climbs, segment);
    }),
  );
};

/**
 * The segments of a path with `.` and `..` resolved; a `..` at the root climbs nowhere.
 */
const resolvedSegments = (segments: readonly string[]): readonly string[] => {
  const [, kept] = Array.mapAccum(Array.reverse(segments), 0, readSegment);

  return Array.reverse(Array.flatten(kept));
};

/**
 * A path joined onto a folder and normalised, as the shell resolves a relative path: `.` and `..` resolved, slashes
 * collapsed.
 */
export const resolvePath = (folder: string, file: string) => {
  const joined = pipe(file, String.startsWith('/')) ? file : `${folder}/${file}`;

  const kept = resolvedSegments(String.split(joined, '/'));

  return `/${Array.join(kept, '/')}`;
};
