import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { FixturesCommand } from '#src/shared/model/fixtures-command.ts';

/**
 * Reads a command of the heads as an application gives it.
 */
const decodeFixtures = Schema.decodeUnknownEffect(FixturesCommand);

/**
 * A command that programs the rails' heads.
 */
const railsWith = (parameters: Schema.Json) => {
  return {
    fixtures: [
      {
        group: 'rails',
        parameters,
      },
    ],
  };
};

/**
 * Parameters of a head the client refuses, each with the field its failure names and what it says of it.
 */
const REFUSED: readonly (readonly [parameters: Schema.Json, field: string, problem: string])[] = [
  [{ dimmer: 2 }, '["dimmer"]', 'Expected 0 to 1'],
  [
    {
      dimmer: {},
    },
    '["dimmer"]',
    'a channel takes values, a phaser or a swing',
  ],
  [
    {
      dimmer: {
        isStepped: true,
      },
    },
    '["dimmer"]',
    'a channel takes values, a phaser or a swing',
  ],
  [
    {
      rotatingGobo: {},
    },
    '["rotatingGobo"]',
    'a channel of whole numbers takes values or a phaser',
  ],
  [
    {
      color: {},
    },
    '["color"]',
    'a channel of colour takes values or a phaser',
  ],
  [
    {
      dimmer: {
        values: [],
      },
    },
    '["dimmer"]["values"]',
    'at least 1',
  ],
  [
    {
      dimmer: {
        values: [0, 2],
      },
    },
    '["dimmer"]["values"][1]',
    'Expected 0 to 1',
  ],
  [
    {
      dimmer: {
        phaser: {
          steps: [{ value: 0 }],
        },
      },
    },
    '["dimmer"]["phaser"]["steps"]',
    'at least 2',
  ],
  [
    {
      dimmer: {
        phaser: {
          steps: [{ value: 0 }, { value: 1 }],
        },
        values: [1],
      },
    },
    '["dimmer"]["phaser"]',
    'values or a phaser, not both',
  ],
  [
    {
      tilt: {
        swing: {
          steps: [
            {
              value: -300,
            },
            { value: 5 },
          ],
        },
      },
    },
    '["tilt"]["swing"]["steps"][0]["value"]',
    'Expected',
  ],
  [
    {
      color: {
        preset: 'House',
        values: [{ preset: 'House' }],
      },
    },
    '["color"]',
    'Expected exactly one member to match',
  ],
];

describe('What a channel of a command takes', () => {
  it.effect('refuses what the stage would refuse of a channel, naming the field', () => {
    return Effect.forEach(
      REFUSED,
      ([parameters, field, problem]) => {
        return Effect.map(Effect.flip(decodeFixtures(railsWith(parameters))), ({ message }) => {
          assert.include(message, field);
          assert.include(message, problem);
        });
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });
});
