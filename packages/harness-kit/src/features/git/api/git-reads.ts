import { runProcess } from '@studio/effect-kit';
import { Array, Context, Duration, Effect, Layer, Option, String } from 'effect';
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
 * Runs git with the given arguments where a location points it: its standard output without the final line break when
 * it exits 0; none when it fails, cannot start (a missing folder), or runs out of time.
 */
const read = (location: GitLocation, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make('git', [...locationOptions(location), ...args], {
      cwd: location.folder,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(READ_TIMEOUT),
    Effect.map((run) => {
      if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
        return Option.none<string>();
      }

      return Option.some(String.trimEnd(run.stdout));
    }),
    Effect.orElseSucceed(Option.none<string>),
  );
};

/**
 * The git reads on the spawner the layer is built with.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return {
    read: (location: GitLocation, args: readonly string[]) => {
      return Effect.provideService(read(location, args), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
    },
  };
});

/**
 * What the git guards ask a repository: `read(location, args)` runs `git <args>` where the location points it and gives
 * its output when git answers, none when it does not (no repository, an unknown ref, a missing folder). Tests give a
 * stand-in with `GitReads.of`.
 */
export class GitReads extends Context.Service<GitReads>()('@studio/harness-kit/features/git/api/git-reads/GitReads', {
  make,
}) {
  /**
   * The reads of the spawner the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}

/**
 * The lines of a read's output; none for empty output.
 */
export const outputLines = (output: string) => {
  return Array.filter(String.split(output, '\n'), String.isNonEmpty);
};
