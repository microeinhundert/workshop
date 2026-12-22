import { Array, Chunk, Function, Match, Option, pipe, String } from 'effect';

/**
 * The slashes of a path, with a `.` after them, that end a segment which names nothing: an empty one or `.`.
 */
const EMPTY_SEGMENTS = /(?:\/\.?(?=\/|$))+/gu;

/**
 * A `..` segment, which climbs one folder.
 */
const CLIMBING_SEGMENT = /\/\.\.(?:\/|$)/u;

/**
 * An absolute path without its `..` segments, each of which takes the folder before it, if any, with it.
 */
const climbed = (path: string) => {
  const segments = pipe(
    path,
    String.split('/'),
    Array.drop(1),
    Array.reduce(Chunk.empty<string>(), (kept, segment) => {
      return Match.value(segment).pipe(
        Match.when('..', () => {
          return Chunk.dropRight(kept, 1);
        }),
        Match.orElse(() => {
          return Chunk.append(kept, segment);
        }),
      );
    }),
  );

  return String.concat('/', Array.join(segments, '/'));
};

/**
 * A path read from the root, with its `.` and `..` segments resolved and its slashes collapsed. Most paths hold no
 * `..`, and a line may hold one of thousands of segments, so only a path with one is read segment by segment.
 */
export const normalizePath = (path: string) => {
  const collapsed = pipe(`/${path}`, String.replaceAll(EMPTY_SEGMENTS, ''));

  if (CLIMBING_SEGMENT.test(collapsed)) {
    return climbed(collapsed);
  }

  return pipe(collapsed, Option.liftPredicate(String.isNonEmpty), Option.getOrElse(Function.constant('/')));
};

/**
 * The folder a path names from a folder: an absolute path alone, a relative one below the folder.
 */
export const resolveFrom = (cwd: Option.Option<string>, path: string) => {
  if (pipe(path, String.startsWith('/'))) {
    return Option.some(normalizePath(path));
  }

  return Option.map(cwd, (folder) => {
    return normalizePath(`${folder}/${path}`);
  });
};
