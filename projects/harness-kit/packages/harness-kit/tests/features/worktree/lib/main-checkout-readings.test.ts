import { NodeFileSystem, NodePath } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { makeMeter, spend } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Exit, Function, Layer, MutableRef, Option, pipe, Result, Schema, String, Struct } from 'effect';

import { lineDecision } from '#src/features/worktree/lib/main-checkout-readings.ts';
import type { MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands-options.ts';
import { LineReadFailed } from '#src/features/worktree/model/main-checkout-failures.ts';
import { type LineReading, type ScreenedLine, screenedReadings } from '#src/shared/model/screened-commands.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';
import { ALLOWING, judging, reading, refusal, refusals, REFUSING, START } from '#tests/helpers/main-checkout-line-readings.ts';

/**
 * A reading that overflows the call stack, as that of a line nested too deeply does.
 */
const overflowing: LineReading = {
  name: 'possible',
  read: () => {
    return {
      ...overflowing.read(),
    };
  },
};

/**
 * A reading that stops on a defect of the parser.
 */
const broken: LineReading = {
  name: 'possible',
  read: () => {
    return Option.getOrThrow(Option.none<ScreenedLine>());
  },
};

/**
 * Work no line of these tests spends.
 */
const PLENTY = 100_000_000;

/**
 * A line read and judged under the given options, the default ones unless
 * given, with the given work to spend: the Decision, and the work it took.
 */
const decidedWithin = Effect.fnUntraced(function* (line: string, work: number, options: MainCheckoutCommandsOptions = ALLOWING) {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work,
  });

  const { possible, written } = screenedReadings(line, START, meter);

  const decision = yield* lineDecision([written, possible], judging(options, meter));

  return {
    answer: decision._tag,
    spent: work - MutableRef.get(meter.left),
  };
});

layer(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer))('lineDecision', (it) => {
  it.effect('refuses what the first reading finds before it starts the second, under both values of unknown', () => {
    return Effect.gen(function* () {
      const reasons = yield* refusals([reading('git -C /repo commit'), broken]);

      assert.match(Array.join(reasons, '\n'), /^`git -C \/repo commit` runs in the main checkout.*\n`git -C \/repo commit` runs in the main checkout/u);
    });
  });

  it.effect('refuses what the first reading cannot judge before it starts the second, with unknown set to refuse', () => {
    return Effect.gen(function* () {
      const reason = yield* refusal([reading('git -C "$X" commit'), broken], judging(REFUSING));

      assert.include(reason, 'runs in a folder a variable');
    });
  });

  it.effect('refuses what only the second reading finds, under both values of unknown', () => {
    return Effect.gen(function* () {
      const reasons = yield* refusals([reading('ls'), reading('git -C /repo commit')]);

      assert.match(Array.join(reasons, '\n'), /^`git -C \/repo commit` runs in the main checkout.*\n`git -C \/repo commit` runs in the main checkout/u);
    });
  });

  it.effect('refuses a line nested too deeply for either reading, under both values of unknown', () => {
    return Effect.gen(function* () {
      const first = yield* refusals([overflowing, reading('ls')]);
      const second = yield* refusals([reading('ls'), overflowing]);

      assert.deepStrictEqual(Array.map([...first, ...second], String.startsWith('This command line nests too deeply')), [true, true, true, true]);
    });
  });

  it.effect('asks about a line nested too deeply, with decision set to ask', () => {
    return Effect.gen(function* () {
      const decision = yield* lineDecision(
        [overflowing],
        judging({
          ...ALLOWING,
          decision: 'ask',
        }),
      );

      assert.strictEqual(decision._tag, 'Ask');
    });
  });

  it.effect('refuses a harmless line whose bound falls anywhere in it: the parse, either walk or the judgement', () => {
    return Effect.gen(function* () {
      const line = 'git -C /tmp/a log; git -C /tmp/b log; x && cd /tmp/c; git log';
      const { answer, spent } = yield* decidedWithin(line, PLENTY);

      const cutShort = yield* Effect.forEach(
        Array.makeBy(40, (step) => {
          return Math.floor((spent * step) / 40);
        }),
        (work) => {
          return Effect.map(decidedWithin(line, work), Struct.get('answer'));
        },
        {
          concurrency: 1,
        },
      );

      const whole = yield* decidedWithin(line, spent);

      assert.strictEqual(answer, 'Allow');
      assert.strictEqual(whole.answer, 'Allow');
      assert.deepStrictEqual(cutShort, Array.replicate('Deny', 40));
    });
  });

  it.effect('does not judge the part of a line it read before the bound, whichever way it would answer, under both values of unknown', () => {
    return Effect.gen(function* () {
      const reasons = yield* Effect.forEach(
        Array.cartesian(['git -C /repo commit', 'git -C "$X" log', 'cd "$X"', 'if'], [ALLOWING, REFUSING]),
        Effect.fnUntraced(function* ([part, options]: readonly [string, MainCheckoutCommandsOptions]) {
          const meter = makeMeter({
            isTimeUp: Function.constFalse,
            work: 100,
          });

          const cutShort: LineReading = {
            name: 'written',
            read: () => {
              spend(meter, PLENTY, 'walking');

              return reading(part).read();
            },
          };

          return yield* refusal([cutShort], judging(options, meter));
        }),
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.map(reasons, String.startsWith('This command line costs too much to read')), Array.replicate(true, 8));
    });
  });

  it.effect('takes what judging a line costs from the same meter: the folders it asks the file system for, the options it reads', () => {
    return Effect.gen(function* () {
      const oneFolder = yield* decidedWithin(pipe('git -C /tmp/a1 log; ', String.repeat(9)), PLENTY);

      const nineFolders = yield* decidedWithin(
        pipe(
          Array.range(1, 9),
          Array.map((index) => {
            return `git -C /tmp/a${index} log; `;
          }),
          Array.join(''),
        ),
        PLENTY,
      );

      const words = yield* decidedWithin(`git log ${pipe('.C a ', String.repeat(500))}`, PLENTY);
      const options = yield* decidedWithin(`git log ${pipe('-C a ', String.repeat(500))}`, PLENTY);

      // In both readings: eight more folders at a few thousand units each, and 500 options with 1000 words after them.
      assert.isAbove(nineFolders.spent - oneFolder.spent, 2 * 8 * 1000);
      assert.isAbove(options.spent - words.spent, 2 * 500 * 500);
    });
  });

  it.effect('takes the words it reads for paths from the same meter, with paths set to refuse', () => {
    return Effect.gen(function* () {
      const line = `cat ${pipe('a ', String.repeat(1000))}`;

      const ignoring = yield* decidedWithin(line, PLENTY);

      const lookingAtPaths = yield* decidedWithin(line, PLENTY, {
        ...ALLOWING,
        paths: 'refuse',
      });

      // In both readings: a thousand words, each with the folder it may climb from.
      assert.isAbove(lookingAtPaths.spent - ignoring.spent, 2 * 1000 * START.cwd.length);
    });
  });

  it.effect('says in the debug log which bound a refused line reached, while doing what, in which reading', () => {
    return Effect.gen(function* () {
      const meter = makeMeter({
        isTimeUp: Function.constFalse,
        work: 100,
      });

      const bounded = yield* capturedLogs(lineDecision([reading('ls')], judging(ALLOWING, meter)));
      const overflown = yield* capturedLogs(lineDecision([reading('ls'), overflowing], judging(ALLOWING)));

      assert.match(Array.join(bounded.lines, '\n'), /message=main_checkout_reading_limited.* bound=work during=judging reading=written/u);
      assert.match(Array.join(overflown.lines, '\n'), /message=main_checkout_reading_limited.* bound=nesting during=walking reading=possible problem="RangeError: /u);
    });
  });

  it.effect('dies of what stopped a reading on anything but a limit, for the fail mode to answer, under both values of unknown', () => {
    return Effect.gen(function* () {
      const exits = yield* Effect.forEach(
        [ALLOWING, REFUSING],
        (options) => {
          return Effect.exit(lineDecision([reading('ls'), broken], judging(options)));
        },
        {
          concurrency: 1,
        },
      );

      const read = Array.map(exits, (exit) => {
        return Option.exists(Result.getSuccess(Exit.findDefect(exit)), Schema.is(LineReadFailed));
      });

      assert.deepStrictEqual(read, [true, true]);
    });
  });
});
