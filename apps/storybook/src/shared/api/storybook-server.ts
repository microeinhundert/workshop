import { streamProcessLines, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Deferred, Duration, Effect, Fiber, Function, Option, pipe, Ref, Result, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { StorybookLost } from '#src/shared/api/storybook-failures.ts';

/**
 * The port a Storybook at work says it is at, once it is up, on the address that only this machine reaches.
 */
const OWN_PORT = /Local:\s+http:\/\/127\.0\.0\.1:(\d+)\//u;

/**
 * Storybook's own command, on a free port of this machine alone and with nothing sent.
 */
const devCommand = (host: string) => {
  return ChildProcess.make('storybook', ['dev', '--ci', '--no-version-updates'], {
    cwd: host,
    env: {
      STORYBOOK_DISABLE_TELEMETRY: '1',
    },
    extendEnv: true,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });
};

/**
 * How long a Storybook may take to come up. One takes 3 seconds, and 10 on a machine with ten times the work it can do.
 */
const START_DEADLINE = Duration.seconds(45);

/**
 * How many of the last lines Storybook printed a failure repeats.
 */
const LAST_LINES = 20;

/**
 * A Storybook that is not there as it should be, with the last lines it printed.
 */
const lost = (printed: Ref.Ref<readonly string[]>, what: string) => {
  return Effect.flatMap(Ref.get(printed), (lines) => {
    return StorybookLost.make({
      message: Array.join([what, ...lines], '\n'),
    });
  });
};

/**
 * Starts a Storybook and reads what it prints: `printed` keeps the last of it, and `up` is given its port. It goes on
 * for as long as the Storybook runs, and fails once that has ended by itself.
 */
const running = (host: string, printed: Ref.Ref<readonly string[]>, up: Deferred.Deferred<string>) => {
  return streamProcessLines(devCommand(host), Function.constant(Effect.void)).pipe(
    Stream.tap((line) => {
      return Ref.update(printed, (lines) => {
        return pipe(lines, Array.append(line), Array.takeRight(LAST_LINES));
      });
    }),
    Stream.filterMap((line) => {
      return pipe(line, String.match(OWN_PORT), Option.flatMap(Array.get(1)), Result.fromOption(Function.constVoid));
    }),
    Stream.runForEach((port) => {
      return Deferred.succeed(up, port);
    }),
    Effect.andThen(lost(printed, 'Storybook ended by itself. The last it printed:')),
  );
};

/**
 * Starts the Storybook with the configuration in the folder `host` and gives its port once
 * it is up. It ends with the scope, and what it prints is read until then, or it would stand
 * still. `held` goes on for as long as it runs, and fails once it has ended by itself.
 */
export const startStorybook = Effect.fn('startStorybook')(function* (host: string) {
  const printed = yield* Ref.make<readonly string[]>([]);
  const up = yield* Deferred.make<string>();
  const fiber = yield* Effect.forkScoped(running(host, printed, up));
  const held = Fiber.join(fiber);

  const port = yield* Effect.raceFirst(Deferred.await(up), held).pipe(
    Effect.timeoutOrElse({
      duration: START_DEADLINE,
      orElse: () => {
        return lost(printed, `Storybook did not say within ${Duration.format(START_DEADLINE)} where it is. The last it printed:`);
      },
    }),
  );

  return {
    held,
    port,
  };
});
