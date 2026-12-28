import { DETACHED_START_SCRIPT, ownProcessId, PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Number } from 'effect';
import { ChildProcess } from 'effect/process';

import type { HandOverPlaces } from '#src/features/app-update/api/hand-over-record.ts';
import { HAND_OVER_SCRIPT, REOPEN_SCRIPT } from '#src/features/app-update/api/hand-over-script.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';

/**
 * The name `sh` gives the scripts as `$0`, which is what a list of the processes shows.
 */
const SCRIPT_NAME = 'app-hand-over';

/**
 * The folders the scripts find the programs of the system in, and no others: what a person has put first in their own
 * is not run.
 */
const SYSTEM_PROGRAMS = '/usr/bin:/bin';

/**
 * How long starting a script may take, which is a moment also on a Mac that has other work. An app that starts waits
 * for it before it opens a window.
 */
const STARTING_DEADLINE = Duration.seconds(10);

/**
 * A time as a script takes it, which counts in whole seconds and takes no less than one.
 */
const seconds = (duration: Duration.Duration) => {
  return `${Number.max(1, Math.ceil(Duration.toSeconds(duration)))}`;
};

/**
 * Starts a script that goes on once this process has ended, in a folder that is never in the way of what it moves.
 */
const startDetached = Effect.fnUntraced(function* (script: string, words: readonly string[]) {
  const starting = ChildProcess.make('/bin/sh', ['-c', DETACHED_START_SCRIPT, SCRIPT_NAME, '/bin/sh', '-c', script, SCRIPT_NAME, ...words], {
    cwd: '/',
    detached: false,
    env: {
      PATH: SYSTEM_PROGRAMS,
    },
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr } = yield* runBoundedProcess(starting, STARTING_DEADLINE).pipe(
    Effect.mapError((cause) => {
      return LibraryUnusable.make({
        cause,
      });
    }),
  );

  if (exitCode !== 0) {
    return yield* LibraryUnusable.make({
      cause: new Error(stderr),
    });
  }
});

/**
 * Starts the script that puts the newer app in the place of this one once this process has ended.
 */
export const startHandOver = Effect.fn('startHandOver')(function* ({ aside, bundle, record, staged }: HandOverPlaces) {
  const { confirming, ended, opener, quitting } = yield* HandOverMeans;
  const pid = yield* ownProcessId;
  const times = Array.map([quitting, confirming, ended], seconds);

  yield* startDetached(HAND_OVER_SCRIPT, [`${pid}`, bundle, staged, aside, record, opener, ...times]);
});

/**
 * Starts the script that opens an app once this process has ended.
 */
export const startReopening = Effect.fn('startReopening')(function* (bundle: string) {
  const { opener, quitting } = yield* HandOverMeans;
  const pid = yield* ownProcessId;

  yield* startDetached(REOPEN_SCRIPT, [`${pid}`, bundle, opener, seconds(quitting)]);
});
