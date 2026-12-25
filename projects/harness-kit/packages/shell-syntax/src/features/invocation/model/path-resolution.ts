import { Array, Chunk, Function, Match, Option, pipe, String } from 'effect';

/**
 * The slashes of a path, with a `.` after them, that end a segment which names nothing: an empty one or `.`.
 */
const EMPTY_SEGMENTS = /(?:\/\.?(?=\/|$))+/gu;

/**
 * A `..` segment, which climbs one folder, with the slash before it.
 */
const CLIMBING_SEGMENT = /\/\.\.(?=\/|$)/u;

/**
 * A path as far as its segments were read: the part before its first `..`, which only a further `..` shortens, and the
 * segments kept after it.
 */
interface Climb {
  readonly folder: string;
  readonly kept: Chunk.Chunk<string>;
}

/**
 * The climb after a `..`: without the last segment kept, or else without the last of the folder's; the root stays.
 */
const climbedOnce = ({ folder, kept }: Climb): Climb => {
  if (Chunk.isNonEmpty(kept)) {
    return {
      folder,
      kept: Chunk.dropRight(kept, 1),
    };
  }

  const above = pipe(folder, String.lastIndexOf('/'), Option.getOrElse(Function.constant(0)));

  return {
    folder: pipe(folder, String.slice(0, above)),
    kept,
  };
};

/**
 * A path of whole segments without the `..` among them, the first of which starts at `first`: each takes the folder
 * before it, if any, with it.
 */
const climbed = (path: string, first: number) => {
  const start: Climb = {
    folder: pipe(path, String.slice(0, first)),
    kept: Chunk.empty(),
  };

  const { folder, kept } = pipe(
    path,
    String.slice(first + 1),
    String.split('/'),
    Array.reduce(start, (climb: Climb, segment) => {
      return Match.value(segment).pipe(
        Match.when('..', () => {
          return climbedOnce(climb);
        }),
        Match.orElse(() => {
          return {
            ...climb,
            kept: Chunk.append(climb.kept, segment),
          };
        }),
      );
    }),
  );

  return Array.join([folder, ...kept], '/');
};

/**
 * A path read from the root, with its `.` and `..` segments resolved and its slashes collapsed. A line may go through a
 * folder of thousands of segments again and again, so only what follows a path's first `..` is read segment by segment.
 */
export const normalizePath = (path: string) => {
  const collapsed = pipe(`/${path}`, String.replaceAll(EMPTY_SEGMENTS, ''));

  const resolved = pipe(
    collapsed,
    String.search(CLIMBING_SEGMENT),
    Option.match({
      onNone: Function.constant(collapsed),
      onSome: (first) => {
        return climbed(collapsed, first);
      },
    }),
  );

  return pipe(resolved, Option.liftPredicate(String.isNonEmpty), Option.getOrElse(Function.constant('/')));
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
