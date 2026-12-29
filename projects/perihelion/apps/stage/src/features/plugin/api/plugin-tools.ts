import { runTool, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PluginUnusable } from '#src/features/plugin/model/plugin-failures.ts';
import { type PluginPin, pluginTitle } from '#src/features/plugin/model/plugin-pin.ts';

/**
 * The Mac's own program for archives, which reads a zip and keeps the
 * modes of its files, as a program that comes with a plugin needs them.
 */
const TAR = '/usr/bin/tar';

/**
 * The Mac's own program for patches.
 */
const PATCH = '/usr/bin/patch';

/**
 * How long either program may take: seconds, but for a disk that hangs.
 */
const DEADLINE = Duration.minutes(5);

/**
 * Runs one of the Mac's programs on a plugin to its end. Fails with
 * `PluginUnusable`, giving what it printed, where it does not end with 0.
 */
const run = Effect.fnUntraced(function* (pin: PluginPin, program: string, args: readonly string[]) {
  const { exitCode, output } = yield* runTool(
    program,
    ChildProcess.make(program, args, {
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
    DEADLINE,
  ).pipe(
    Effect.mapError(({ message }) => {
      return PluginUnusable.make({
        message: `Could not set up ${pluginTitle(pin)}: ${message}.`,
      });
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* PluginUnusable.make({
      message: `Could not set up ${pluginTitle(pin)}: ${program} ended with ${exitCode}; ${String.trim(output)}`,
    });
  }
});

/**
 * Unpacks what is kept of a plugin's archive into a folder that exists.
 */
export const unpackEntries = Effect.fn('unpackEntries')(function* (pin: PluginPin, archive: string, folder: string) {
  const included = Array.flatMap(pin.entries, (entry) => {
    return ['--include', entry];
  });

  yield* run(pin, TAR, ['-xpf', archive, '-C', folder, ...included]);
});

/**
 * Applies a patch to a plugin's folder: only where the lines around each change
 * are the ones it names (`-F0`), only forward (`-N`), and asking nothing (`-t`).
 */
export const applyPatch = Effect.fn('applyPatch')(function* (pin: PluginPin, patch: string, folder: string) {
  yield* run(pin, PATCH, ['-p1', '-F0', '-N', '-t', '-s', '-d', folder, '-i', patch]);
});
