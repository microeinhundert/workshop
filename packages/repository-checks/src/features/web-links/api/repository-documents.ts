import { gitStdout } from '@microeinhundert/git';
import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

/**
 * How long git may take to list the documents.
 */
const LISTING_DEADLINE = Duration.seconds(30);

/**
 * How many files are read at once.
 */
const READS = 16;

/**
 * An entry of `git ls-files --stage` that is a regular file, whose path is the first group: a symbolic link leads to a
 * document that is listed itself.
 */
const REGULAR_FILE = /^100\d+ \S+ \d\t(.+)$/su;

/**
 * The documents git tracks in a working copy, and the lock that names its vendored skills.
 */
export const repositoryDocuments = Effect.fn('repositoryDocuments')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const listing = yield* gitStdout(root, ['ls-files', '--stage', '-z', '--', '*.md', '*.mdx', 'skills-lock.json'], LISTING_DEADLINE);

  const paths = Array.flatMapNullishOr(String.split(listing, '\0'), (entry) => {
    return pipe(entry, String.match(REGULAR_FILE), Option.getOrUndefined)?.[1];
  });

  return yield* Effect.forEach(
    paths,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(root, file)), (text): TextFile => {
        return {
          path: file,
          text,
        };
      });
    },
    {
      concurrency: READS,
    },
  );
});
