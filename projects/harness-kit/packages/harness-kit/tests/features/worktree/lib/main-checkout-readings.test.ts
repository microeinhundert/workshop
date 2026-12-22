import { NodeFileSystem, NodePath } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type Location, makeMeter, spend, unboundedMeter } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Cause, Effect, Exit, Function, Layer, MutableRef, Option, pipe, String, Struct } from 'effect';

import type { Judging } from '#src/features/worktree/lib/main-checkout-reaching.ts';
import { lineDecision } from '#src/features/worktree/lib/main-checkout-readings.ts';
import type { Checkouts, MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands.ts';
import { type LineReading, type ScreenedLine, screenedReadings } from '#src/shared/model/screened-commands.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';
import { denial } from '#tests/helpers/main-checkout-world.ts';

/**
 * The checkouts of a repository that is not on disk, whose folders resolve to themselves.
 */
const CHECKOUTS: Checkouts = {
  mainRoot: '/repo',
  worktree: '/repo/.claude/worktrees/agent',
  worktrees: ['/repo/.claude/worktrees/agent'],
};

/**
 * Where the lines start: in the worktree.
 */
const START: Location = {
  cwd: CHECKOUTS.worktree,
  environment: {},
};

/**
 * The options that let through what the Policy cannot judge, as they are by default.
 */
const ALLOWING: MainCheckoutCommandsOptions = {
  decision: 'deny',
  paths: 'ignore',
  unknown: 'allow',
};

/**
 * The options that refuse what the Policy cannot judge.
 */
const REFUSING: MainCheckoutCommandsOptions = {
  ...ALLOWING,
  unknown: 'refuse',
};

/**
 * How a line is judged under the given options, whatever it costs.
 */
const judging = (options: MainCheckoutCommandsOptions): Judging => {
  return {
    checkouts: CHECKOUTS,
    meter: unboundedMeter(),
    options,
  };
};

/**
 * The reading of a line as it is written, run from the worktree.
 */
const reading = (line: string): LineReading => {
  return screenedReadings(line, START, unboundedMeter()).written;
};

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
 * The reason the Policy refuses the readings of a line with.
 */
const refusal = Effect.fnUntraced(function* (readings: readonly LineReading[], scope: Judging) {
  const decision = yield* lineDecision(readings, scope);

  return Option.getOrThrow(denial(decision)).reason;
});

/**
 * The reasons the Policy refuses the readings of a line with, under both values of `unknown`.
 */
const refusals = (readings: readonly LineReading[]) => {
  return Effect.forEach(
    [ALLOWING, REFUSING],
    (options) => {
      return refusal(readings, judging(options));
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * How many of some reasons say that the line costs too much to read.
 */
const limitsAmong = (reasons: readonly string[]) => {
  return Array.countBy(reasons, String.startsWith('This command line costs too much to read'));
};

/**
 * Work no line of these tests spends.
 */
const PLENTY = 100_000_000;

/**
 * A line read and judged under the default options with the given work to spend: the Decision, and the work it took.
 */
const decidedWithin = Effect.fnUntraced(function* (line: string, work: number) {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work,
  });

  const { possible, written } = screenedReadings(line, START, meter);

  const decision = yield* lineDecision([written, possible], {
    ...judging(ALLOWING),
    meter,
  });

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

      assert.strictEqual(limitsAmong([...first, ...second]), 4);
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

  it.effect('does not judge the part of a line it read before the bound, whichever way it would answer', () => {
    return Effect.gen(function* () {
      const reasons = yield* Effect.forEach(
        ['git -C /repo commit', 'git -C "$X" log', 'cd "$X"', 'if'],
        Effect.fnUntraced(function* (part: string) {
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

          return yield* refusal([cutShort], {
            ...judging(REFUSING),
            meter,
          });
        }),
        {
          concurrency: 1,
        },
      );

      assert.strictEqual(limitsAmong(reasons), 4);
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

  it.effect('says in the debug log which bound a refused line reached, while doing what, in which reading', () => {
    return Effect.gen(function* () {
      const meter = makeMeter({
        isTimeUp: Function.constFalse,
        work: 100,
      });

      const bounded = yield* capturedLogs(
        lineDecision([reading('ls')], {
          ...judging(ALLOWING),
          meter,
        }),
      );

      const overflown = yield* capturedLogs(lineDecision([reading('ls'), overflowing], judging(ALLOWING)));

      assert.match(Array.join(bounded.lines, '\n'), /message=main_checkout_reading_limited.* bound=work during=judging reading=written/u);
      assert.match(Array.join(overflown.lines, '\n'), /message=main_checkout_reading_limited.* bound="LineReadFailed: The parser stopped on RangeError: .*" during=walking reading=possible/u);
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

      const problems = pipe(
        exits,
        Array.map(
          Exit.match({
            onFailure: Cause.pretty,
            onSuccess: Function.constant(''),
          }),
        ),
        Array.join('\n'),
      );

      assert.deepStrictEqual(Array.map(exits, Exit.hasDies), [true, true]);
      assert.include(problems, 'The parser stopped on Error: getOrThrow called on a None');
    });
  });
});
