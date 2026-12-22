import { NodeFileSystem, NodePath } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, pipe, String, Struct } from 'effect';

import { lineDecision } from '#src/features/worktree/lib/main-checkout-readings.ts';
import type { Checkouts, MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands.ts';
import { type LineReading, type ScreenedLine, screenedReadings } from '#src/shared/model/screened-commands.ts';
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
 * The reading of a line as it is written, run from the worktree.
 */
const reading = (line: string): LineReading => {
  return screenedReadings(line, {
    cwd: CHECKOUTS.worktree,
    environment: {},
  }).written;
};

/**
 * A reading that overflows the call stack, as that of a line nested too deeply does.
 */
const overflowing: LineReading = () => {
  return {
    ...overflowing(),
  };
};

/**
 * A reading that stops on a defect of the parser.
 */
const broken: LineReading = () => {
  return Option.getOrThrow(Option.none<ScreenedLine>());
};

/**
 * The reasons the Policy refuses the readings of a line with, under the given options.
 */
const refusal = Effect.fnUntraced(function* (readings: readonly LineReading[], options: MainCheckoutCommandsOptions) {
  const decision = yield* lineDecision(readings, CHECKOUTS, options);

  return Option.getOrThrow(denial(decision)).reason;
});

/**
 * The reasons the Policy refuses the readings of a line with, under both values of `unknown`.
 */
const refusals = (readings: readonly LineReading[]) => {
  return Effect.forEach(
    [ALLOWING, REFUSING],
    (options) => {
      return refusal(readings, options);
    },
    {
      concurrency: 1,
    },
  );
};

layer(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer))('lineDecision', (it) => {
  it.effect('refuses what the first reading finds before it starts the second, under both values of unknown', () => {
    return Effect.gen(function* () {
      const reasons = yield* refusals([reading('git -C /repo commit'), broken]);

      assert.match(Array.join(reasons, '\n'), /^`git -C \/repo commit` runs in the main checkout.*\n`git -C \/repo commit` runs in the main checkout/u);
    });
  });

  it.effect('refuses what the first reading cannot judge before it starts the second, with unknown set to refuse', () => {
    return Effect.gen(function* () {
      const reason = yield* refusal([reading('git -C "$X" commit'), broken], REFUSING);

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

      const named = Array.filter([...first, ...second], (reason) => {
        return pipe(reason, String.startsWith('This command line is nested too deeply or grows too long to read'));
      });

      assert.strictEqual(named.length, 4);
    });
  });

  it.effect('asks about a line nested too deeply, with decision set to ask', () => {
    return Effect.gen(function* () {
      const decision = yield* lineDecision([overflowing], CHECKOUTS, {
        ...ALLOWING,
        decision: 'ask',
      });

      assert.strictEqual(decision._tag, 'Ask');
    });
  });

  it.effect('fails with what stopped a reading on anything but a limit, for the fail mode to answer, under both values of unknown', () => {
    return Effect.gen(function* () {
      const failures = yield* Effect.forEach(
        [ALLOWING, REFUSING],
        (options) => {
          return Effect.flip(lineDecision([reading('ls'), broken], CHECKOUTS, options));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.map(failures, Struct.get('_tag')), ['LineReadFailed', 'LineReadFailed']);
      assert.deepStrictEqual(Array.map(failures, Struct.get('message')), Array.replicate('The parser stopped on Error: getOrThrow called on a None', 2));
      assert.isDefined(failures[0]?.cause);
    });
  });
});
