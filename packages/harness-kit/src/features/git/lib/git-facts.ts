import { Array, Effect, Number, Option } from 'effect';

import { GitReads, outputLines } from '#src/features/git/api/git-reads.ts';
import type { GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * Runs one git read where the location points it.
 */
const gitRead = Effect.fnUntraced(function* (location: GitLocation, args: readonly string[]) {
  const gitReads = yield* GitReads;

  return yield* gitReads.read(location, args);
});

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
export const hasRemote = (location: GitLocation, remote: string) => {
  return Effect.map(gitRead(location, ['remote', 'get-url', remote]), Option.isSome);
};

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
export const firstCommit = Effect.fnUntraced(function* (location: GitLocation, candidates: readonly string[]) {
  const found = yield* Effect.findFirst(candidates, (candidate) => {
    return namesCommit(location, candidate);
  });

  return found;
});

/**
 * Whether a location's working copy is a linked worktree: its own git dir is not the common one.
 */
export const isLinkedWorktree = Effect.fnUntraced(function* (location: GitLocation) {
  const dirs = yield* readLines(location, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']);

  return Option.exists(dirs, (lines) => {
    return Array.dedupe(lines).length > 1;
  });
});
