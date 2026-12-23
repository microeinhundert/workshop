import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { configurationPage } from '#src/shared/model/reference/configuration-page.ts';

/**
 * A configuration of a record of lanes, an array whose elements are of two kinds, an array whose elements name no kind,
 * an array whose elements' kind is any string and one whose elements' kind is an object.
 */
const configuration: Schema.Json = {
  properties: {
    hooks: {
      items: {
        properties: {
          run: {
            type: 'string',
          },
        },
        type: 'object',
      },
      type: 'array',
    },
    hosts: {
      items: {
        anyOf: [
          {
            properties: {
              kind: {
                enum: [
                  {
                    region: 'eu',
                  },
                ],
              },
            },
            type: 'object',
          },
        ],
      },
      type: 'array',
    },
    lanes: {
      patternProperties: {
        '^.*$': {
          properties: {
            source: {
              type: 'string',
            },
          },
          type: 'object',
        },
      },
      type: 'object',
    },
    steps: {
      items: {
        properties: {
          kind: {
            type: 'string',
          },
        },
        type: 'object',
      },
      type: 'array',
    },
    targets: {
      items: {
        anyOf: [
          {
            properties: {
              kind: {
                enum: ['npm'],
              },
            },
            type: 'object',
          },
          {
            properties: {
              kind: {
                enum: ['pages'],
              },
            },
            type: 'object',
          },
        ],
      },
      type: 'array',
    },
  },
  type: 'object',
};

describe('configurationPage', () => {
  it.effect("names a record's values by the record's name without its plural s", () => {
    return Effect.gen(function* () {
      const page = yield* configurationPage({
        commands: [],
        configuration,
        globalFlags: [],
      });

      assert.include(page.text, '## `lanes.<lane>`');
    });
  });

  it.effect("heads an alternative of an array's elements by its kind, and an element without a literal one by the path alone", () => {
    return Effect.gen(function* () {
      const page = yield* configurationPage({
        commands: [],
        configuration,
        globalFlags: [],
      });

      assert.include(page.text, "## `targets[]` with `kind: 'npm'`");
      assert.include(page.text, "## `targets[]` with `kind: 'pages'`");
      assert.include(page.text, '## `hooks[]`\n');
      assert.include(page.text, '## `steps[]`\n');
    });
  });

  it.effect('heads an alternative whose kind is an object by what the object holds, on one line', () => {
    return Effect.gen(function* () {
      const page = yield* configurationPage({
        commands: [],
        configuration,
        globalFlags: [],
      });

      assert.include(page.text, '## `hosts[]` with `kind: \'{"region":"eu"}\'`');
    });
  });
});
