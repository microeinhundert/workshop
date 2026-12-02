import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path } from 'effect';

/**
 * Commits every change of the working copy with the given message at the given date, and returns the new commit.
 */
export const commitAll = Effect.fnUntraced(function* (root: string, message: string, date: string) {
  yield* git(root, ['add', '--all']);

  yield* git(root, ['commit', '--quiet', '--allow-empty', '-m', message], {
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  });

  return yield* git(root, ['rev-parse', 'HEAD']);
});

/**
 * A temporary clone of a bare repository, removed with the scope: the bare repository `<name>.git` and its clone
 * `<name>` (`clone` unless named, a project's identity read from it), one commit on `main`, pushed to `origin/main`,
 * which the clone tracks, and the clone checked out on `main`.
 */
export const clonedRepository = Effect.fnUntraced(function* (name: string = 'clone') {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const origin = path.join(folder, `${name}.git`);
  const root = path.join(folder, name);

  yield* git(folder, ['init', '--quiet', '--bare', origin]);
  yield* git(folder, ['clone', '--quiet', origin, root]);
  yield* git(root, ['checkout', '--quiet', '-b', 'main']);
  const first = yield* commitAll(root, 'first', '2026-01-01T10:00:00Z');
  yield* git(root, ['push', '--quiet', '-u', 'origin', 'main']);

  return {
    first,
    origin,
    root,
  };
});

/**
 * How long a test that builds several clones and runs a check over them may take: git starts dozens of processes, which
 * a machine loaded by other work slows past Vitest's default of 5 seconds.
 */
export const GIT_SCENARIO_TIMEOUT = Duration.toMillis(Duration.seconds(30));
