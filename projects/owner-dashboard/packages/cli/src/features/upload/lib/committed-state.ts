import { changedPaths, headCommit, untrackedPaths } from '@microeinhundert/git';
import { Array, Duration, Effect, String } from 'effect';

import { UploadRefused } from '#src/features/upload/model/upload-failures.ts';

/**
 * How long git may take for one answer.
 */
const GIT_DEADLINE = Duration.seconds(30);

/**
 * How many characters name a commit.
 */
const SHORT_COMMIT = 10;

/**
 * What git says of a working copy: its commit, and the files that are not in it.
 */
const gitState = Effect.fnUntraced(
  function* (folder: string) {
    const [changed, untracked, commit] = yield* Effect.all(
      [
        changedPaths(
          folder,
          {
            base: 'HEAD',
          },
          GIT_DEADLINE,
        ),
        untrackedPaths(folder, GIT_DEADLINE),
        headCommit(folder, GIT_DEADLINE),
      ],
      {
        concurrency: 'unbounded',
      },
    );

    return {
      commit,
      open: Array.appendAll(changed, untracked),
    };
  },
  Effect.mapError((cause) => {
    return UploadRefused.make({
      cause,
      message: `Git could not say what is committed: ${cause.message}`,
    });
  }),
);

/**
 * The commit the page is built from, as the label of its version. Refuses where anything of the working copy is not
 * committed: the shared packages are part of the page too, and the label would name a page that nobody can build again.
 */
export const committedState = Effect.fn('committedState')(function* (folder: string) {
  const { commit, open } = yield* gitState(folder);

  if (Array.isReadonlyArrayNonEmpty(open)) {
    return yield* UploadRefused.make({
      message: `Commit your work first, since the version is named after its commit. Not committed:\n${Array.join(open, '\n')}`,
    });
  }

  return String.takeLeft(commit, SHORT_COMMIT);
});
