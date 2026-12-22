import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, pipe, String } from 'effect';

import { bundledHook } from '#tests/helpers/main-checkout-bin.ts';

/**
 * How long a case may run: some thirty hook runs, four at once, on a loaded machine.
 */
const CASE_TIMEOUT = 120_000;

/**
 * How many processes read a line at each of the two depths next to the edge. Where exactly the call stack ends differs
 * from one process to the next, so that one run is a coin: a hook that took an end inside a Schema for a defect let
 * 103 of 768 such runs through in four rounds, and never fewer than 18 of the 192 a round makes. A line by itself may
 * miss it (4 in 32 did); that all eight miss it at once is, by these counts, rarer than once in ten thousand.
 */
const RUNS = 12;

/**
 * How often the depths are halved until the edge between them is known.
 */
const HALVINGS = 10;

/**
 * What the refusal of a line that reaches the main checkout says.
 */
const REACHES = 'runs in the main checkout';

/**
 * What the refusal of a line past what the parser holds says.
 */
const NESTS = 'nests too deeply or grows too long to read';

/**
 * Two depths of a line: one the parser holds, and one it does not.
 */
type Depths = readonly [number, number];

/**
 * A line by its depth, with the depths its edge lies between.
 */
interface NestedLine {
  readonly depths: Depths;
  readonly kind: string;
  readonly line: (depth: number) => string;
}

/**
 * A command nested the given number of times in what the two texts open and close.
 */
const nested = (depth: number, [open, close]: readonly [string, string], command: string) => {
  return pipe(open, String.repeat(depth), String.concat(command), String.concat(String.repeat(close, depth)));
};

/**
 * A line of the given number of substitutions round groups round a command in the main checkout that reads a variable:
 * the parser makes its first node of that kind there, at the deepest point of the line. A group takes a small part of
 * the stack a substitution does, so that the four numbers of substitutions put the end of the stack at different places
 * within what the innermost command takes.
 */
const groupsBelow = (substitutions: number): NestedLine => {
  return {
    depths: [0, 100],
    kind: `groups in ${substitutions} substitutions`,
    line: (groups) => {
      return nested(substitutions, ['A=$(', ')'], nested(groups, ['{ ', '; }'], 'D=MAIN && cd $D && ls'));
    },
  };
};

/**
 * A line of one construct round a command in the main checkout that reads a variable.
 */
const constructs = (kind: string, open: string, close: string): NestedLine => {
  return {
    depths: [200, 900],
    kind,
    line: (depth) => {
      return nested(depth, [open, close], 'D=MAIN; git -C "$D" commit');
    },
  };
};

/**
 * Whether a run of the hook refused its line for the given reason.
 */
const isRefusedFor = (reason: string) => {
  return ({ exitCode, stderr }: { readonly exitCode: number; readonly stderr: string }) => {
    return exitCode === 2 && String.includes(stderr, reason);
  };
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin and main-checkout-commands where the call stack ends', (it) => {
  it.effect.each([
    {
      ...groupsBelow(216),
    },
    {
      ...groupsBelow(219),
    },
    {
      ...groupsBelow(220),
    },
    {
      ...groupsBelow(223),
    },
    {
      ...constructs('groups', '{ ', '; }'),
    },
    {
      ...constructs('branches', 'if a; then ', '; fi'),
    },
    {
      ...constructs('groups after &&', 'a && { ', '; }'),
    },
    {
      ...constructs('arms', 'case x in a) ', ';; esac'),
    },
  ])(
    'refuses a line at the edge in every process, for what it reaches or for how it nests: $kind',
    ({ depths, line }) => {
      return Effect.gen(function* () {
        const hook = yield* bundledHook;

        /**
         * The depths halved once, by what one process answers in the middle; an answer that is no refusal for either
         * reason ends the test, as it does at the edge.
         */
        const halved = ([held, lost]: Depths) => {
          const middle = Math.floor((held + lost) / 2);

          return Effect.map(hook(line(middle)), (run): Depths => {
            if (isRefusedFor(REACHES)(run)) {
              return [middle, lost];
            }

            assert.include(run.stderr, NESTS);

            return [held, middle];
          });
        };

        const [held, edge] = yield* Effect.reduce(Array.range(1, HALVINGS), Function.constant(depths), halved);

        assert.isAbove(held, depths[0], 'the edge moved below the depths of this row: no process held the line at any of them, so let the row start with a line that nests less');
        assert.isBelow(edge, depths[1], 'the edge moved above the depths of this row: every process held the line at all of them, so let the row end with a line that nests more');

        const runs = yield* Effect.forEach(Array.flatten([Array.replicate(line(edge - 1), RUNS), Array.replicate(line(edge), RUNS)]), hook, {
          concurrency: 4,
        });

        const reached = Array.filter(runs, isRefusedFor(REACHES));
        const past = Array.filter(runs, isRefusedFor(NESTS));

        assert.deepStrictEqual(Array.difference(runs, [...reached, ...past]), []);
      });
    },
    CASE_TIMEOUT,
  );
});
