import { Array, Effect, Function, Option, pipe, String } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { FALLBACK_DEFAULT_BRANCH } from '#src/features/git/model/branch-conventions.ts';
import type { GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * Runs one git read where the location points it.
 */
const gitRead = (location: GitLocation, args: readonly string[]) => {
  return GitReads.use((gitReads) => {
    return gitReads.read(location, args);
  });
};

/**
 * The repository's default branch: the one the remote's `HEAD` names (`refs/remotes/origin/HEAD` naming
 * `refs/remotes/origin/main` gives `main`), else `main`, as when the remote's `HEAD` was never set. The full ref is
 * read, since a short name turns ambiguous beside a local branch of the same name.
 */
export const defaultBranch = Effect.fnUntraced(function* (location: GitLocation, remote: string) {
  const prefix = `refs/remotes/${remote}/`;
  const remoteHead = yield* gitRead(location, ['symbolic-ref', '--quiet', `${prefix}HEAD`]);

  return pipe(remoteHead, Option.filter(String.startsWith(prefix)), Option.map(String.slice(prefix.length)), Option.filter(String.isNonEmpty), Option.getOrElse(Function.constant(FALLBACK_DEFAULT_BRANCH)));
});

/**
 * The shared branches of a repository: those a configuration names, else its default branch alone, which the given
 * read gives (`defaultBranch`, read once per decision by the caller and handed to every use).
 */
export const sharedBranches = <Failure, Requirements>(configured: Option.Option<readonly string[]>, repositoryDefault: Effect.Effect<string, Failure, Requirements>) => {
  return Option.match(configured, {
    onNone: () => {
      return Effect.map(repositoryDefault, Array.of);
    },
    onSome: (branches) => {
      return Effect.succeed(branches);
    },
  });
};
