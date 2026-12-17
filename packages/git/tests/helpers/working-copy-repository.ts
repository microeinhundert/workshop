import { Duration, Effect, FileSystem, Path } from 'effect';

import { git } from '#tests/helpers/hermetic-git.ts';
import { temporaryDirectory } from '#tests/helpers/temporary-directory.ts';

/**
 * How long a read gets in a case that expects an answer.
 */
export const DEADLINE = Duration.seconds(20);

/**
 * A repository whose branch `main` holds one commit that adds `README.md`.
 */
export const repository = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory();

  yield* git(root, ['init', '--quiet']);
  yield* fileSystem.writeFileString(path.join(root, 'README.md'), '# Widgets\n');
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Add the readme']);

  return root;
});
