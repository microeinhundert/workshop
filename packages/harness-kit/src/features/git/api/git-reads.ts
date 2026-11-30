import { runProcess } from '@studio/effect-kit';
import { Array, Context, Duration, Effect, FileSystem, Layer, Option, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { SHUTDOWN_GRACE } from '#src/shared/api/external-call.ts';
import type { GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * How long one git read may take; git answers these from the repository's files, far sooner.
 */
const READ_TIMEOUT = Duration.seconds(5);

/**
 * The global options that point git at a location's git dir and work tree.
 */
const locationOptions = (location: GitLocation) => {
  return [
    ...Option.toArray(
      Option.map(location.gitDir, (gitDir) => {
        return `--git-dir=${gitDir}`;
      }),
    ),
    ...Option.toArray(
      Option.map(location.workTree, (workTree) => {
        return `--work-tree=${workTree}`;
      }),
    ),
  ];
};

/**
 * A git read that gave no answer: git could not be started, was ended by a signal or ran out of time. A Policy that
 * needs the answer fails with it, so its fail mode decides the call, rather than reading it as a value that is unset.
 */
export class GitReadFailed extends Schema.TaggedError<
  GitReadFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitReadFailed', {
  message: Schema.String,
}) {}

/**
 * The failure of a git read that gave no answer, naming the read, the folder and the problem.
 */
const noAnswer = (location: GitLocation, args: readonly string[]) => {
  return (problem: { readonly message: string }) => {
    return GitReadFailed.make({
      message: `git ${Array.join(args, ' ')} in ${location.folder} gave no answer: ${problem.message}`,
    });
  };
};

/**
 * Runs git with the given arguments where a location points it: its standard output without the final line break when
 * it exits 0, and none when git answers with another exit code (an unset setting, an unknown ref, no repository) or the
 * folder does not exist. A git that cannot start, is ended by a signal or runs out of time fails with `GitReadFailed`.
 */
const read = Effect.fnUntraced(function* (location: GitLocation, args: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folderExists = yield* fileSystem.exists(location.folder).pipe(Effect.mapError(noAnswer(location, args)));

  if (!folderExists) {
    return Option.none<string>();
  }

  const run = yield* runProcess(
    ChildProcess.make('git', [...locationOptions(location), ...args], {
      cwd: location.folder,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(Effect.timeout(READ_TIMEOUT), Effect.mapError(noAnswer(location, args)));

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Option.none<string>();
  }

  return Option.some(String.trimEnd(run.stdout));
});

/**
 * The git reads on the spawner and file system the layer is built with.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const fileSystem = yield* FileSystem.FileSystem;

  return {
    read: (location: GitLocation, args: readonly string[]) => {
      return read(location, args).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner), Effect.provideService(FileSystem.FileSystem, fileSystem));
    },
  };
});

/**
 * What the git guards ask a repository: `read(location, args)` runs `git <args>` where the location points it and gives
 * its output when git exits 0, none when git answers otherwise (no repository, an unknown ref, an unset setting) or the
 * folder is missing, and fails with `GitReadFailed` when git gives no answer. Tests give a stand-in with
 * `GitReads.of`.
 */
export class GitReads extends Context.Service<GitReads>()('@studio/harness-kit/features/git/api/git-reads/GitReads', {
  make,
}) {
  /**
   * The reads of the spawner and file system the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}

/**
 * The lines of a read's output; none for empty output.
 */
export const outputLines = (output: string) => {
  return Array.filter(String.split(output, '\n'), String.isNonEmpty);
};
