import { type ProcessRun, type ProcessSignalled, runProcess, signalProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import type { InstalledVersion } from '@microeinhundert/updates';
import { Deferred, Effect, Fiber, Match, type PlatformError, Struct } from 'effect';
import { ChildProcess, type ChildProcessSpawner } from 'effect/process';

import { StageEnded } from '#src/features/playback/model/playback-failures.ts';
import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { sentryFreeEnvironment } from '#src/shared/api/sentry-free-environment.ts';

/**
 * The switches of a packaged Stage: a window of its own, its Remote Control servers, and no trace
 * server, which would listen beyond this machine. `-gpulockstep` has Metal keep one picture on
 * its way in place of three, so that a strobe hit comes with its beat; Vulkan does not read it.
 */
const STAGE_SWITCHES = ['-windowed', '-RCWebControlEnable', '-notraceserver', '-gpulockstep'];

/**
 * A Stage this program has started.
 */
interface StageProcess {
  /**
   * Waits until the process has ended, and fails then with how it did.
   */
  readonly lost: Effect.Effect<never, StageEnded>;
  readonly pid: ChildProcessSpawner.ProcessId;
}

/**
 * Whether a process this program started is still there.
 */
export const isAlive = Effect.fnUntraced(function* (pid: ChildProcessSpawner.ProcessId) {
  // The id is the spawner's own, so a refusal of it is a defect.
  const outcome = yield* Effect.orDie(
    signalProcess({
      group: false,
      id: pid,
      signal: 'probe',
    }),
  );

  return outcome !== 'gone';
});

/**
 * How the process of a Stage ended. One that a person closes by its own window ends with the code 0.
 */
const endingOf = ({ exitCode }: ProcessRun) => {
  return StageEnded.make({
    hasFault: exitCode !== 0,
    status: `${exitCode}`,
  });
};

/**
 * How the process of a Stage ended that has no exit code: a signal ended it,
 * or its end could not be observed, which says nothing against the Stage.
 */
const brokenEndingOf = Match.typeTags<PlatformError.PlatformError | ProcessSignalled, StageEnded>()({
  PlatformError: ({ reason }) => {
    return StageEnded.make({
      hasFault: false,
      status: reason._tag,
    });
  },
  ProcessSignalled: ({ signal }) => {
    return StageEnded.make({
      hasFault: true,
      status: signal,
    });
  },
});

/**
 * Starts the Stage, for the scope: closing it asks the Stage and everything it started to end, and kills what is left
 * of them after a grace. Its output goes nowhere, as that of an app the Finder opens.
 */
export const startStage = Effect.fn('startStage')(function* ({ executable, version }: InstalledVersion) {
  const stageEnvironment = yield* StageEnvironment;
  const variables = yield* stageEnvironment(version);
  const started = yield* Deferred.make<ChildProcessSpawner.ProcessId>();

  const command = ChildProcess.make(executable, STAGE_SWITCHES, {
    env: Struct.assign(sentryFreeEnvironment(), variables),
    extendEnv: false,
    forceKillAfter: WRITE_GRACE,
    stderr: 'ignore',
    stdin: 'ignore',
    stdout: 'ignore',
  });

  const running = yield* runProcess(command, (pid) => {
    return Deferred.succeed(started, pid);
  }).pipe(Effect.forkScoped);

  // A program that could not be started fails before there is an id.
  const pid = yield* Effect.raceFirst(Deferred.await(started), Effect.andThen(Fiber.join(running), Effect.never));

  const stageProcess: StageProcess = {
    lost: Effect.gen(function* () {
      const run = yield* Effect.mapError(Fiber.join(running), brokenEndingOf);

      return yield* endingOf(run);
    }),
    pid,
  };

  return stageProcess;
});
