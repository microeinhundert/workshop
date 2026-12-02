import { Array, Effect, FileSystem, Match, Path, pipe, type PlatformError, String } from 'effect';

/**
 * The folder a walk through a path has reached, and the segments it has not walked yet.
 */
interface PathWalk {
  readonly folder: string;
  readonly rest: readonly string[];
}

/**
 * The entry a segment names from a physical folder: `..` its physical parent, any other its entry of that name.
 */
const segmentEntry = (path: Path.Path, folder: string, segment: string) => {
  return Match.value(segment).pipe(
    Match.when('..', () => {
      return path.dirname(folder);
    }),
    Match.orElse(() => {
      return path.join(folder, segment);
    }),
  );
};

/**
 * Walks a path segment by segment from a physical folder: an existing entry becomes its real path (every symbolic link
 * on it followed), and a missing one ends the walk with the rest appended as written.
 */
const walkSegment = Effect.fnUntraced(function* ({ folder, rest }: PathWalk): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (!Array.isReadonlyArrayNonEmpty(rest)) {
    return folder;
  }

  const entry = segmentEntry(path, folder, Array.headNonEmpty(rest));
  const next = Array.tailNonEmpty(rest);
  const exists = yield* fileSystem.exists(entry);

  if (!exists) {
    return path.join(entry, ...next);
  }

  return yield* walkSegment({
    folder: yield* fileSystem.realPath(entry),
    rest: next,
  });
});

/**
 * The physical path of a file, resolved from the given folder as the file system resolves it: every symbolic link to a
 * folder on the way and a final symbolic link to a file followed, `..` taking the physical parent, and a missing tail
 * appended as written. Fails when the file system cannot tell what an entry is.
 */
export const physicalPath = Effect.fn('physicalPath')(function* (cwd: string, file: string) {
  const path = yield* Path.Path;
  const absolute = path.isAbsolute(file) ? file : `${cwd}/${file}`;

  const segments = pipe(
    absolute,
    String.split('/'),
    Array.filter((segment) => {
      return String.isNonEmpty(segment) && segment !== '.';
    }),
  );

  return yield* walkSegment({
    folder: '/',
    rest: segments,
  });
});
