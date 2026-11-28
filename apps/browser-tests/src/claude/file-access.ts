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
 * The lexical segments of an absolute path, with `.` and `..` resolved, so a path cannot leave a folder by walking
 * up.
 */
const pathSegments = (path: string) => {
  return Array.reduce(String.split(path, '/'), Array.empty<string>(), (segments, segment) => {
    return Match.value(segment).pipe(
      Match.whenOr('', '.', () => {
        return segments;
      }),
      Match.when('..', () => {
        return Array.dropRight(segments, 1);
      }),
      Match.orElse(() => {
        return Array.append(segments, segment);
      }),
    );
  });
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
