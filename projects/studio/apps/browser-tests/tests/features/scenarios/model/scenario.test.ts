import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { ScenarioJsonSchema } from '#src/features/scenarios/model/scenario.ts';

/**
 * Reads a scenario from its JSON text.
 */
const decodeScenario = Schema.decodeEffect(ScenarioJsonSchema);

describe('Scenario', () => {
  it.effect('combines several builders in their order', () => {
    return Effect.gen(function* () {
      const scenario = yield* decodeScenario('[{"builder":"completed-generations","count":2},{"builder":"group-in-progress","size":3},{"builder":"failed-generation"}]');

      assert.deepStrictEqual(scenario, [
        {
          builder: 'completed-generations',
          count: 2,
        },
        {
          builder: 'group-in-progress',
          size: 3,
        },
        {
          builder: 'failed-generation',
        },
      ]);
    });
  });

  it.effect('accepts an empty scenario', () => {
    return Effect.gen(function* () {
      const scenario = yield* decodeScenario('[]');

      assert.deepStrictEqual(scenario, []);
    });
  });

  it.effect.each([
    {
      json: '[{"builder":"teleported-user"}]',
      name: 'an unknown builder',
    },
    {
      json: '[{"builder":"completed-generations"}]',
      name: 'a builder without its parameter',
    },
    {
      json: '[{"builder":"completed-generations","count":0}]',
      name: 'a count below the minimum',
    },
    {
      json: '[{"builder":"completed-generations","count":7}]',
      name: 'a count above the maximum',
    },
    {
      json: '[{"builder":"completed-generations","count":1.5}]',
      name: 'a fractional count',
    },
    {
      json: '[{"builder":"group-in-progress","size":1}]',
      name: 'a group of one',
    },
    {
      json: '{"builder":"connected-key"}',
      name: 'a single step outside a list',
    },
  ])('rejects $name', ({ json }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeScenario(json));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });
});
