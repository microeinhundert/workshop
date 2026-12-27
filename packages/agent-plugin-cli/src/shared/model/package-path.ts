import { Array, Match, Option, pipe, String } from 'effect';

/**
 * The segments kept after one more segment: `.` and empty segments are dropped and `..` climbs, or none when it climbs
 * above the start.
 */
const keepSegment = (path: readonly string[], segment: string): Option.Option<readonly string[]> => {
  return Match.value(segment).pipe(
    Match.when('..', () => {
      return pipe(Option.liftPredicate(path, Array.isReadonlyArrayNonEmpty), Option.map(Array.initNonEmpty));
    }),
    Match.whenOr('.', '', () => {
      return Option.some(path);
    }),
    Match.orElse(() => {
      return Option.some(Array.append(path, segment));
    }),
  );
};

/**
 * The package path a relative path names from a package folder ('' for the root), or none when it leaves the package.
 */
export const resolvePath = (base: string, relative: string): Option.Option<string> => {
  const segments = [...String.split(base, '/'), ...String.split(relative, '/')];

  return pipe(
    Array.reduce(segments, Option.some<readonly string[]>([]), (kept, segment) => {
      return Option.flatMap(kept, (path) => {
        return keepSegment(path, segment);
      });
    }),
    Option.map(Array.join('/')),
  );
};

/**
 * The folder of a package path, '' for a file at the root.
 */
export const folderOf = (path: string) => {
  return pipe(path, String.split('/'), Array.dropRight(1), Array.join('/'));
};
