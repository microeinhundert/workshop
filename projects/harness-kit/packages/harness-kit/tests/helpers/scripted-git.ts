import { Array, Effect, Function, Option, pipe, Record, Ref } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { GitReadFailed } from '#src/features/git/model/git-failures.ts';
import type { GitLocation } from '#src/features/git/model/git-location.ts';

/**
 * What a stand-in repository answers: its git reads by their arguments joined with spaces (`branch --show-current`),
 * each the output git would print. A read it does not list fails, as git does for an unknown ref or setting.
 */
export type ScriptedRepository = {
  readonly [args in string]: string;
};

/**
 * Stand-in repositories by the folder (or git dir) a command is pointed at.
 */
export type ScriptedRepositories = {
  readonly [folder in string]: ScriptedRepository;
};

/**
 * Git reads answered from stand-in repositories: a location is looked up by its git dir, else its folder; one that is
 * not listed is no repository, so every read fails.
 */
export const scriptedGit = (repositories: ScriptedRepositories) => {
  return GitReads.of({
    read: (location: GitLocation, args: readonly string[]) => {
      const key = Option.getOrElse(location.gitDir, Function.constant(location.folder));

      return Effect.succeed(
        pipe(
          Record.get(repositories, key),
          Option.flatMap((repository) => {
            return Record.get(repository, Array.join(args, ' '));
          }),
        ),
      );
    },
  });
};

/**
 * Git reads answered from stand-in repositories, as {@link scriptedGit} answers them, that also record each read's
 * arguments joined with spaces: the reads, and what they recorded so far.
 */
export const recordingGit = Effect.fnUntraced(function* (repositories: ScriptedRepositories) {
  const recorded = yield* Ref.make<readonly string[]>([]);
  const scripted = scriptedGit(repositories);

  const gitReads = GitReads.of({
    read: (location: GitLocation, args: readonly string[]) => {
      return Effect.andThen(Ref.update(recorded, Array.append(Array.join(args, ' '))), scripted.read(location, args));
    },
  });

  return {
    gitReads,
    reads: Ref.get(recorded),
  };
});

/**
 * The git read that names the branch `origin/HEAD` points at, the repository's default branch.
 */
export const REMOTE_HEAD = 'symbolic-ref --quiet refs/remotes/origin/HEAD';

/**
 * A repository at the given root (`/work/repository` unless named) with an `origin` remote whose `HEAD` names
 * `develop`, the default branch, and `HEAD` on the given branch.
 */
export const onBranch = (branch: string, root = '/work/repository') => {
  return {
    [REMOTE_HEAD]: 'refs/remotes/origin/develop',
    'remote get-url origin': 'git@forge.example:team/app.git',
    'rev-parse --git-dir': '.git',
    'rev-parse --show-toplevel': root,
    'symbolic-ref --quiet --short HEAD': branch,
  };
};

/**
 * Git reads that never answer: every read fails as a git that ran out of time does.
 */
export const silentGit = GitReads.of({
  read: (location: GitLocation, args: readonly string[]) => {
    return Effect.fail(
      GitReadFailed.make({
        message: `git ${Array.join(args, ' ')} in ${location.folder} gave no answer: timed out`,
      }),
    );
  },
});
