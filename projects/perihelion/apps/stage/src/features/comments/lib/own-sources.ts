import { ignoredPaths } from '@microeinhundert/git';
import { Array, Boolean, Effect, FileSystem, Function, Option, Path, Result, String, Tuple } from 'effect';

import { askGit, GIT_DEADLINE } from '#src/features/comments/lib/comment-git.ts';
import { CommentSourcesLinked } from '#src/features/comments/model/comment-failures.ts';

/**
 * Whether a file or folder of the stage stands where its path says, behind no link; one that a link leads nowhere to
 * does not. The stage's own folder may stand behind one.
 */
const standsInPlace = Effect.fnUntraced(function* (root: string, place: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stage = yield* fileSystem.realPath(root);
  const real = yield* fileSystem.realPath(path.join(root, place)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  return Option.contains(real, path.join(stage, place));
});

/**
 * The places on the way to a file of the stage, each a folder deeper, the file itself last.
 */
const wayTo = (path: Path.Path, file: string): readonly string[] => {
  const [, places] = Array.mapAccum(String.split(file, path.sep), '', (folder, name) => {
    const place = path.join(folder, name);

    return Tuple.make(place, place);
  });

  return places;
};

/**
 * A file of the stage, or the first link on the way to it as a failure.
 */
const unlinked = (root: string) => {
  return Effect.fnUntraced(function* (file: string) {
    if (yield* standsInPlace(root, file)) {
      return Result.succeed(file);
    }

    const path = yield* Path.Path;

    const link = yield* Effect.findFirst(wayTo(path, file), (place) => {
      return Effect.map(standsInPlace(root, place), Boolean.not);
    });

    return Result.fail(Option.getOrElse(link, Function.constant(file)));
  });
};

/**
 * The files that are the stage's own among some of its folder: those git does not ignore. Fails with
 * `CommentSourcesLinked` where one stands behind a link that git does not ignore, since it may be anybody's, and
 * leaving it out without a failure would pass over it in a check whose output nobody reads.
 */
export const ownSources = Effect.fn('ownSources')(function* (root: string, files: readonly string[]) {
  if (Array.isReadonlyArrayEmpty(files)) {
    return files;
  }

  const read = yield* Effect.forEach(files, unlinked(root), {
    concurrency: 1,
  });

  const [standing, behind] = Array.separate(read);
  const links = Array.dedupe(behind);
  const ignored = yield* ignoredPaths(root, Array.appendAll(links, standing), GIT_DEADLINE).pipe(askGit());
  const kept = Array.difference(links, ignored);

  if (Array.isReadonlyArrayNonEmpty(kept)) {
    return yield* CommentSourcesLinked.make({
      links: kept,
      message: `comments: links, which are neither read nor written through: ${Array.join(kept, ', ')}. Take them out of Source/ and Shaders/, and name a file where it stands.`,
    });
  }

  return Array.difference(standing, ignored);
});
