import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { againstStage } from '#tests/helpers/remote-stage.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * A value a flag refuses, one for each kind of check, and the line a person reads under the help.
 */
interface Refusal {
  readonly args: readonly string[];
  readonly kind: string;
  readonly printed: string;
}

/**
 * Refusals of the `remote` command line, which sends nothing for them.
 */
const REMOTE_REFUSALS: readonly Refusal[] = [
  {
    args: ['set-fixtures', '--id', '0', '--dimmer', '2.0'],
    kind: 'a number outside its range, echoed as typed',
    printed: 'Invalid value for flag --dimmer: "2.0". Expected 0 to 1',
  },
  {
    args: ['set-fixtures', '--id', '0', '--dimmer', 'bright'],
    kind: 'text where a number goes',
    printed: 'Invalid value for flag --dimmer: "bright". Expected a number',
  },
  {
    args: ['set-fixtures', '--id', '2.5'],
    kind: 'a fraction where a whole number goes',
    printed: 'Invalid value for flag --id: "2.5". Expected a whole number',
  },
  {
    args: ['set-show', '--primary', '2,0,0'],
    kind: 'a part of the value outside its range, named in words',
    printed: 'Invalid value for flag --primary: "2,0,0". Expected 0 to 1 for red',
  },
  {
    args: ['set-show', '--primary', '2,0'],
    kind: 'a value not in the form of its text',
    printed: 'Invalid value for flag --primary: "2,0". Expected red,green,blue, each a number, such as 1,0.1,0.05',
  },
];

/**
 * Refusals of the `stage` command line, which starts nothing for them.
 */
const STAGE_REFUSALS: readonly Refusal[] = [
  {
    args: ['capture', '--name', '../front'],
    kind: 'a value a check of the project refuses',
    printed: 'Invalid value for flag --name: "../front". Expected a name of letters, digits, _, . and - alone',
  },
  {
    args: ['capture', '--camera', '0,2', '--target', '0,1.5,0'],
    kind: 'a point not in the form of its text',
    printed: 'Invalid value for flag --camera: "0,2". Expected across,up,toward in metres, such as -7.6,2.1,2.8',
  },
  {
    args: ['mcp', '--call', 'call_tool', '--arguments', '[1, 2'],
    kind: 'arguments that are not a JSON object',
    printed: 'Invalid value for flag --arguments: "[1, 2". Expected a JSON object, such as {"name": "Spot"}',
  },
  {
    args: ['capture', '--view', 'balcony'],
    kind: 'a name none of a literal flag’s choices is, in the words of Effect’s choice flags',
    printed: 'Invalid value for flag --view: "balcony". Expected: "floor" | "in-crowd" | "crane" | "booth" | "solo" | "stage" | "hall" | "front-row"',
  },
  {
    args: ['generate', '--only', 'Map;Crowd'],
    kind: 'steps not joined by commas',
    printed: 'Invalid value for flag --only: "Map;Crowd". Expected step names joined by commas, such as Materials,StageMap',
  },
];

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('What a person reads where a flag refuses its value', (it) => {
  it.effect.each(REMOTE_REFUSALS)('remote: $kind', ({ args, printed }) => {
    return Effect.gen(function* () {
      const { bodies, errored } = yield* againstStage(args, 200, {});

      assert.deepStrictEqual(errored, [`\nERROR\n  ${printed}`]);
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect.each(STAGE_REFUSALS)('stage: $kind', ({ args, printed }) => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(args);
      const errored = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errored, [`\nERROR\n  ${printed}`]);
      assert.deepStrictEqual(lines, []);
    });
  });
});
