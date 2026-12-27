import { signalProcess, streamProcessLines, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Deferred, Duration, Effect, Fiber, Schedule, Stream, Struct } from 'effect';
import { ChildProcess, type ChildProcessSpawner } from 'effect/process';

import type { StageProgram } from '#src/features/playback/model/stage-control.ts';
import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { sentryFreeEnvironment } from '#src/shared/api/sentry-free-environment.ts';

/**
 * The switches of a packaged Stage: a window of its own, its Remote Control servers, and no trace server, which would
 * listen beyond this machine.
 */
const STAGE_SWITCHES = ['-windowed', '-RCWebControlEnable', '-notraceserver'];

/**
 * How often a process is looked for whose output has not ended.
 */
const LOOK_INTERVAL = Duration.seconds(1);

/**
 * A Stage this program has started.
 */
interface StageProcess {
  /**
   * Waits until the process has ended.
   */
  readonly ended: Effect.Effect<void>;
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
 * Starts the Stage, for the scope: closing it asks the Stage and everything it started to
 * end, and kills what is left of them after a grace. Its output is read and dropped, so that it never waits for a
 * reader.
 */
export const startStage = Effect.fn('startStage')(function* ({ executable, version }: StageProgram) {
  const stageEnvironment = yield* StageEnvironment;
  const variables = yield* stageEnvironment(version);
  const started = yield* Deferred.make<ChildProcessSpawner.ProcessId>();

  const command = ChildProcess.make(executable, STAGE_SWITCHES, {
    env: Struct.assign(sentryFreeEnvironment(), variables),
    extendEnv: false,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const output = yield* streamProcessLines(command, (id) => {
    return Effect.asVoid(Deferred.succeed(started, id));
  }).pipe(Stream.runDrain, Effect.forkScoped);

  // The output of a program that could not be started fails before there is an id.
  const pid = yield* Effect.raceFirst(Deferred.await(started), Effect.andThen(Fiber.join(output), Effect.never));

  // The output outlives the process where a process it started holds it open.
  const gone = Effect.repeat(isAlive(pid), {
    schedule: Schedule.spaced(LOOK_INTERVAL),
    until: (isLeft) => {
      return !isLeft;
    },
  });

  const stageProcess: StageProcess = {
    ended: Effect.asVoid(Effect.raceFirst(Fiber.await(output), gone)),
    pid,
  };

  return stageProcess;
});
