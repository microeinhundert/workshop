import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Array, Console, Duration, Effect, Exit, Fiber, FileSystem, Function, Path, pipe, Record, Schema, Sink, Stdio, Stream, String } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { withRunTime } from '#src/app/cli/run-time.ts';

/**
 * How a script of the workspace starts the command line, before the command's own words.
 */
const COMMAND_LINE = 'node src/app/cli.ts ';

/**
 * How long the program of a case runs on the test clock.
 */
const RUN = Duration.minutes(11);

/**
 * Reads the scripts of the workspace's `package.json`.
 */
const decodeManifest = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      scripts: Schema.Record(Schema.String, Schema.String),
    }),
  ),
);

/**
 * Runs a program as the command line runs one on the arguments, timed.
 */
const timed = <Value, Failure, Requirements>(args: readonly string[], program: Effect.Effect<Value, Failure, Requirements>) => {
  return withRunTime(program).pipe(
    Effect.provideService(
      Stdio.Stdio,
      Stdio.make({
        args: Effect.succeed(args),
        stderr: Function.constant(Sink.drain),
        stdin: Stream.empty,
        stdout: Function.constant(Sink.drain),
      }),
    ),
  );
};

/**
 * The words the scripts of the workspace give the command line, by the script's name.
 */
const scriptWords = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', '..', 'package.json'));
  const { scripts } = yield* decodeManifest(text);

  return pipe(
    scripts,
    Record.filter(String.startsWith(COMMAND_LINE)),
    Record.map((script) => {
      return String.split(String.slice(script, COMMAND_LINE.length), ' ');
    }),
  );
});

/**
 * Whether a script starts the engine or a tool of it, or drives the engine it started, whose time it is to print.
 */
const isTimedScript = (name: string) => {
  return String.startsWith(name, 'unreal:') || name === 'compare:reaches';
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Run time of a command', (it) => {
  it.effect('prints how long the command ran as the last line on standard error, and gives its answer on', () => {
    return Effect.gen(function* () {
      const program = Effect.sleep(RUN).pipe(Effect.andThen(Console.error('what it says')), Effect.as('the answer'));
      const fiber = yield* forkUntilSleeping(timed(['lint', '--since', 'HEAD'], program), RUN);

      yield* TestClock.adjust(RUN);

      const answer = yield* Fiber.join(fiber);
      const errored = yield* TestConsole.errorLines;
      const printed = yield* TestConsole.logLines;

      assert.strictEqual(answer, 'the answer');
      assert.deepStrictEqual(errored, ['what it says', 'unreal:lint ran for 11m.']);
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect('prints it where the command fails, whose failure it leaves as it is, and where it is interrupted', () => {
    return Effect.gen(function* () {
      const failed = yield* Effect.exit(timed(['compare', 'reaches'], Effect.fail('refused')));
      const fiber = yield* forkUntilSleeping(timed(['game'], Effect.sleep(RUN)), RUN);

      yield* TestClock.adjust(Duration.millis(61_200));
      yield* Fiber.interrupt(fiber);

      const interrupted = yield* Fiber.await(fiber);
      const errored = yield* TestConsole.errorLines;

      assert.deepStrictEqual(failed, Exit.fail('refused'));
      assert.isTrue(Exit.hasInterrupts(interrupted));
      assert.deepStrictEqual(errored, ['compare:reaches ran for 1s.', 'unreal:game ran for 1m 2s.']);
    });
  });

  it.effect('prints how long the command ran where the clock of the host is set back meanwhile', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(Duration.toMillis(Duration.hours(1)));
      yield* timed(['build'], Effect.andThen(TestClock.adjust(RUN), TestClock.setTime(0)));

      const errored = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errored, ['unreal:build ran for 11m.']);
    });
  });

  it.effect('names every unreal:* script and compare:reaches by its name, and times no other command, nor a line that names none', () => {
    return Effect.gen(function* () {
      const words = yield* scriptWords;

      yield* Effect.forEach(
        [...Record.values(words), []],
        (args) => {
          return timed(args, Effect.void);
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const names = Array.filter(Record.keys(words), isTimedScript);
      const errored = yield* TestConsole.errorLines;

      assert.isAbove(names.length, 0);
      assert.deepStrictEqual(
        errored,
        Array.map(names, (name) => {
          return `${name} ran for 1s.`;
        }),
      );
    });
  });
});
