import { Array, Effect, Function, Number, Option, pipe, String } from 'effect';

import { GitReads, outputLines } from '#src/features/git/api/git-reads.ts';
import { FALLBACK_DEFAULT_BRANCH } from '#src/features/git/model/branch-conventions.ts';
import type { GitLocation } from '#src/features/git/model/git-location.ts';

/**
 * Runs one git read where the location points it.
 */
const gitRead = (location: GitLocation, args: readonly string[]) => {
  return GitReads.use((gitReads) => {
    return gitReads.read(location, args);
  });
};

/**
 * The branch a location's `HEAD` is on; none when it is detached or the location is no repository.
 */
export const currentBranch = (location: GitLocation) => {
  return gitRead(location, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
};

/**
 * The toplevel of the working copy a location lies in; none outside a repository.
 */
export const toplevel = (location: GitLocation) => {
  return gitRead(location, ['rev-parse', '--show-toplevel']);
};

/**
 * Whether a location lies in a repository.
 */
export const isRepository = (location: GitLocation) => {
  return Effect.map(gitRead(location, ['rev-parse', '--git-dir']), Option.isSome);
};

/**
 * Whether a revision names a commit at a location.
 */
export const namesCommit = (location: GitLocation, revision: string) => {
  return Effect.map(gitRead(location, ['rev-parse', '--quiet', '--verify', `${revision}^{commit}`]), Option.isSome);
};

/**
 * Whether a location's repository has the given remote.
 */
const hasRemote = (location: GitLocation, remote: string) => {
  return Effect.map(gitRead(location, ['remote', 'get-url', remote]), Option.isSome);
};

/**
 * Whether a location's repository holds a remote-tracking ref of the given remote (`refs/remotes/<remote>/…`), as a
 * clone does after its remote was removed or a checkout that fetched without configuring one.
 */
export const hasRemoteRefs = (location: GitLocation, remote: string) => {
  return Effect.map(gitRead(location, ['for-each-ref', '--count=1', '--format=%(refname)', `refs/remotes/${remote}/`]), Option.exists(String.isNonEmpty));
};

/**
 * Whether a location's repository works with the given remote: it has the remote configured, or holds refs of it.
 */
export const knowsRemote = Effect.fnUntraced(function* (location: GitLocation, remote: string) {
  if (yield* hasRemote(location, remote)) {
    return true;
  }

  return yield* hasRemoteRefs(location, remote);
});

/**
 * The value of a git setting at a location; none when it is unset.
 */
export const settingValue = (location: GitLocation, name: string) => {
  return gitRead(location, ['config', '--get', name]);
};

/**
 * How many commits `HEAD` has that the base does not; none when git cannot count them.
 */
export const commitsSince = (location: GitLocation, base: string) => {
  return Effect.map(gitRead(location, ['rev-list', '--count', `${base}..HEAD`]), Option.flatMap(Number.parse));
};

/**
 * The lines git prints for a read; none when git does not answer.
 */
export const readLines = (location: GitLocation, args: readonly string[]) => {
  return Effect.map(gitRead(location, args), Option.map(outputLines));
};

/**
 * The first of the candidate revisions that names a commit at a location.
 */
export const firstCommit = (location: GitLocation, candidates: readonly string[]) => {
  return Effect.findFirst(candidates, (candidate) => {
    return namesCommit(location, candidate);
  });
};

/**
 * Whether a location's working copy is a linked worktree: its own git dir is not the common one.
 */
export const isLinkedWorktree = Effect.fn('isLinkedWorktree')(function* (location: GitLocation) {
  const dirs = yield* readLines(location, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']);

  return Option.exists(dirs, (lines) => {
    return Array.dedupe(lines).length > 1;
  });
});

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
