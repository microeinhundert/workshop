import { Effect, FileSystem, Path } from 'effect';

import { withBlankLinesEmptied } from '#src/shared/model/changelog-entry.ts';
import { ChangesetsFailed } from '#src/shared/model/changesets-failures.ts';

/**
 * The `CHANGELOG.md` Changesets wrote in a versioned workspace's folder, read.
 */
export const writtenChangelog = Effect.fn('writtenChangelog')(function* (folder: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(folder, 'CHANGELOG.md')).pipe(
    Effect.mapError((error) => {
      return ChangesetsFailed.make({
        fix: `Make the changelog of ${name} readable.`,
        message: `The changelog Changesets wrote for ${name} could not be read: ${error.message}.`,
      });
    }),
  );
});

/**
 * Empties the lines of only whitespace in the `CHANGELOG.md` Changesets wrote in a versioned workspace's folder
 * ({@link withBlankLinesEmptied}), leaving a changelog that has none untouched.
 */
export const emptyBlankLines = Effect.fn('emptyBlankLines')(function* (folder: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const changelog = yield* writtenChangelog(folder, name);
  const emptied = withBlankLinesEmptied(changelog);

  if (emptied === changelog) {
    return;
  }

  yield* fileSystem.writeFileString(path.join(folder, 'CHANGELOG.md'), emptied).pipe(
    Effect.mapError((error) => {
      return ChangesetsFailed.make({
        fix: `Make the changelog of ${name} writable.`,
        message: `The changelog Changesets wrote for ${name} could not be rewritten without its blank lines' whitespace: ${error.message}.`,
      });
    }),
  );
});
