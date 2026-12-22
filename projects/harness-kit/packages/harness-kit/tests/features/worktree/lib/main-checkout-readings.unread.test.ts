import { NodeFileSystem, NodePath } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ParseStop } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, BigInt, Clock, Effect, Exit, FileSystem, Function, Layer, MutableRef, Option, pipe, PlatformError, Result, Schema, String } from 'effect';

import { lineDecision } from '#src/features/worktree/lib/main-checkout-readings.ts';
import { readingMeter } from '#src/features/worktree/lib/reading-meter.ts';
import { LineReadFailed } from '#src/features/worktree/model/main-checkout-failures.ts';
import type { LineReading } from '#src/shared/model/screened-commands.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';
import { ALLOWING, judging, reading, refusal, refusals, REFUSING } from '#tests/helpers/line-readings.ts';
import { steppedClock } from '#tests/helpers/stepped-clock.ts';

/**
 * The reading of a line whose parse, or that of a script it runs, stopped for the given kind of reason: what the line
 * runs beside is known.
 */
const stopped = (line: string, kind: ParseStop['kind']): LineReading => {
  return {
    name: 'written',
    read: () => {
      return {
        ...reading(line).read(),
        complete: false,
        stops: [
          ParseStop.make({
            kind,
            problem: `a ${kind} of the parser`,
          }),
        ],
      };
    },
  };
};

/**
 * A file system in which each path resolves to itself but `/shut`, which fails as the given error says.
 */
const fileSystemWhere = (error: PlatformError.PlatformError) => {
  return FileSystem.makeNoop({
    realPath: (path) => {
      if (pipe(path, String.startsWith('/shut'))) {
        return Effect.fail(error);
      }

      return Effect.succeed(path);
    },
  });
};

/**
 * The failure of `realPath` with the given reason.
 */
const pathFailure = (reason: PlatformError.SystemErrorTag) => {
  return PlatformError.systemError({
    _tag: reason,
    method: 'realPath',
    module: 'FileSystem',
    pathOrDescriptor: '/shut',
  });
};

/**
 * The failures of a path that may be there all the same, by what fails: each reason a file system gives for one but
 * that it is missing, `Unknown` for a name too long among them, and the argument it refuses, a NUL.
 */
const PATH_FAILURES: readonly {
  readonly failure: Function.LazyArg<PlatformError.PlatformError>;
  readonly what: string;
}[] = [
  {
    failure: () => {
      return pathFailure('PermissionDenied');
    },
    what: 'no permission',
  },
  {
    failure: () => {
      return pathFailure('BadResource');
    },
    what: 'a link that goes round, or a file where a folder would stand',
  },
  {
    failure: () => {
      return pathFailure('Unknown');
    },
    what: 'any error the file system has no name for',
  },
  {
    failure: () => {
      return pathFailure('TimedOut');
    },
    what: 'no answer in time',
  },
  {
    failure: () => {
      return PlatformError.badArgument({
        method: 'realPath',
        module: 'FileSystem',
      });
    },
    what: 'an argument it refuses',
  },
];

/**
 * A clock on which a second goes by each time it is read.
 */
const hastyClock = () => {
  const seconds = MutableRef.make(0n);

  return steppedClock({
    monotonic: () => {
      return MutableRef.updateAndGet(seconds, BigInt.increment) * 1_000_000_000n;
    },
    wall: Function.constant(0),
  });
};

layer(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer))('lineDecision on a line it could not read or judge whole', (it) => {
  it.effect('refuses a line past what the parser holds, under both values of unknown, and logs what it exceeded', () => {
    return Effect.gen(function* () {
      const { lines, value } = yield* capturedLogs(refusals([stopped('ls', 'limit')]));

      assert.deepStrictEqual(Array.map(value, String.startsWith('This command line nests too deeply or grows too long to read')), [true, true]);
      assert.match(Array.join(lines, '\n'), /message=main_checkout_reading_limited.* bound=nesting during=parsing reading=written problem="a limit of the parser"/u);
    });
  });

  it.effect('names what a line does in the main checkout beside a script the parser could not read, whatever stopped it', () => {
    return Effect.gen(function* () {
      const limit = yield* refusals([stopped('git -C /repo commit', 'limit')]);
      const defect = yield* refusals([stopped('git -C /repo commit', 'defect')]);

      assert.deepStrictEqual(Array.map([...limit, ...defect], String.startsWith('`git -C /repo commit` runs in the main checkout')), [true, true, true, true]);
    });
  });

  it.effect('dies of a line the parser stopped on by a defect, for the fail mode to answer', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(lineDecision([stopped('ls', 'defect')], judging(ALLOWING)));
      const defect = Result.getSuccess(Exit.findDefect(exit));

      assert.isTrue(Option.exists(defect, Schema.is(LineReadFailed)));
      assert.include(globalThis.String(Option.getOrThrow(defect)), 'a defect of the parser');
    });
  });

  it.effect('refuses such a line as one read in part, with unknown set to refuse, and logs the problem', () => {
    return Effect.gen(function* () {
      const { lines, value } = yield* capturedLogs(refusal([stopped('ls', 'defect')], judging(REFUSING)));

      assert.include(value, 'The parser reads only part of this command line');
      assert.match(Array.join(lines, '\n'), /message=main_checkout_parse_stopped.* problem="a defect of the parser" reading=written/u);
    });
  });

  it.effect('refuses a line that exceeds a limit while it is judged, and logs the limit, not the error around it', () => {
    return Effect.gen(function* () {
      const overflow = new Error('a check stopped', {
        cause: new RangeError('Maximum call stack size exceeded'),
      });

      const { lines, value } = yield* capturedLogs(
        refusals([reading('ls')]).pipe(
          Effect.provideService(
            FileSystem.FileSystem,
            FileSystem.makeNoop({
              realPath: () => {
                return Effect.die(overflow);
              },
            }),
          ),
        ),
      );

      assert.deepStrictEqual(Array.map(value, String.startsWith('This command line nests too deeply')), [true, true]);
      assert.match(Array.join(lines, '\n'), /message=main_checkout_reading_limited.* bound=nesting during=judging reading=written problem="RangeError: Maximum call stack size exceeded"/u);
    });
  });

  it.effect('refuses a line whose time is up before it is judged, and logs the deadline', () => {
    return Effect.gen(function* () {
      const meter = yield* readingMeter.pipe(Effect.provideService(Clock.Clock, hastyClock()));

      const { lines, value } = yield* capturedLogs(refusal([reading('git -C /tmp/a log; git -C /tmp/b log; git -C /tmp/c log')], judging(ALLOWING, meter)));

      assert.include(value, 'This command line takes too long to read');
      assert.match(Array.join(lines, '\n'), /message=main_checkout_reading_limited.* bound=deadline during=judging reading=written/u);
    });
  });

  it.effect.each(PATH_FAILURES)('judges what else a line does where a folder of it cannot be resolved, and then fails with it: $what', ({ failure }) => {
    return Effect.gen(function* () {
      const error = failure();
      const fileSystem = fileSystemWhere(error);
      const found = yield* refusal([reading('git -C /shut log; git -C /repo commit')], judging(ALLOWING)).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));

      const { lines, value } = yield* capturedLogs(Effect.flip(lineDecision([reading('git -C /shut log'), reading('ls')], judging(ALLOWING))).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem)));

      assert.include(found, '`git -C /repo commit` runs in the main checkout');
      assert.strictEqual(value, error);
      assert.match(Array.join(lines, '\n'), /message=main_checkout_path_unresolved.* problem=/u);
    });
  });

  it.effect('takes a folder that is not there as it is written, since a command may still make it', () => {
    return Effect.gen(function* () {
      const fileSystem = fileSystemWhere(pathFailure('NotFound'));

      const { lines, value } = yield* capturedLogs(lineDecision([reading('git -C /shut log')], judging(REFUSING)).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem)));

      assert.strictEqual(value._tag, 'Allow');
      assert.deepStrictEqual(lines, []);
    });
  });
});
