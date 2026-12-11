import { Effect, Option, Path, pipe, Predicate, String } from 'effect';

import { CommandFailed } from '#src/app/cli/command-failures.ts';
import { ConfigFlag, type RunFlags } from '#src/app/cli/command-flags.ts';
import type { RunOptions } from '#src/features/check/lib/check-run.ts';
import { configPath, repositoryRootOf } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';

/**
 * A failure as the command line reads it: its message, and its fix or what git wrote to its standard error where it
 * carries them.
 */
interface RunFailure {
  readonly _tag?: unknown;
  readonly fix?: unknown;
  readonly message: string;
  readonly name?: unknown;
  readonly stderr?: unknown;
}

/**
 * The fix of a failure that names none, or an empty one: git not finding a repository, no root `package.json` with
 * `workspaces`, a file that cannot be read or a Check that failed.
 */
const fixOf = (failure: RunFailure) => {
  if (Predicate.isString(failure.fix) && String.isNonEmpty(String.trim(failure.fix))) {
    return failure.fix;
  }

  if (Predicate.isTagged(failure, 'TrackedFilesUnlisted')) {
    return 'Run workspace-checks inside a git repository, or name the root of one with `--root <folder>`.';
  }

  if (Predicate.isTagged(failure, 'ManifestFolderMissing') || Predicate.isTagged(failure, 'WorkspaceGlobInvalid')) {
    return 'Run workspace-checks inside a repository whose root package.json declares its `workspaces` as globs below the root, or name that root with `--root <folder>`.';
  }

  return 'Make the file the message names readable, or correct the Check that failed, then run the command again.';
};

/**
 * The message of a failure, or, where a Check failed with an empty one, the kind of failure it is (its tag, else its
 * name), so that the command line never has nothing to print.
 */
const ownMessageOf = (failure: RunFailure) => {
  if (String.isNonEmpty(String.trim(failure.message))) {
    return failure.message;
  }

  const kind = Predicate.isString(failure._tag) ? failure._tag : failure.name;

  if (!Predicate.isString(kind) || String.isEmpty(kind)) {
    return 'A Check failed with a failure that has no message.';
  }

  return `A Check failed with a ${kind} that has no message.`;
};

/**
 * The message of a failure, followed by what git wrote to its standard error where the failure carries it.
 */
const messageOf = (failure: RunFailure) => {
  const message = ownMessageOf(failure);
  const stderr = Predicate.isString(failure.stderr) ? String.trim(failure.stderr) : '';

  if (String.isEmpty(stderr)) {
    return message;
  }

  return pipe(message, String.concat(': '), String.concat(stderr));
};

/**
 * A failure of the configuration, the repository or a Check as the command line reports it: its message and its fix,
 * the one it names or the one its cause calls for.
 */
export const commandFailure = (failure: RunFailure) => {
  return CommandFailed.make({
    fix: fixOf(failure),
    message: messageOf(failure),
  });
};

/**
 * What a run of the command line runs on: the repository root `--root` names, else the one of the working directory,
 * and the entries `--check` names.
 */
const runOptions = Effect.fnUntraced(function* (flags: RunFlags) {
  const path = yield* Path.Path;

  const root = yield* repositoryRootOf(
    Option.map(flags.root, (folder) => {
      return path.resolve(folder);
    }),
  );

  return Option.match(flags.checks, {
    onNone: (): RunOptions => {
      return {
        root,
      };
    },
    onSome: (checks): RunOptions => {
      return {
        checks,
        root,
      };
    },
  });
});

/**
 * The configuration of the repository the flags name, found as `--config` says and loaded with the package's
 * constructors, and what to run it on; a failure becomes `CommandFailed`.
 */
export const configuredRun = Effect.fn('configuredRun')(function* (flags: RunFlags) {
  const configFlag = yield* ConfigFlag;
  const options = yield* runOptions(flags);

  const file = yield* configPath({
    config: configFlag,
    root: Option.some(options.root),
  });

  const config = yield* loadConfig(BUILT_IN_CONSTRUCTORS, file);

  return {
    config,
    file,
    options,
  };
}, Effect.mapError(commandFailure));
