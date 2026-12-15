import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { configurationPage } from '#src/shared/model/reference/configuration-page.ts';

/**
 * A configuration of a record of objects, of an array of entries and Checks written in code, and of an array whose
 * elements are of one kind.
 */
const configuration: Schema.Json = {
  properties: {
    checks: {
      items: {
        anyOf: [
          {
            properties: {
              use: {
                type: 'string',
              },
            },
            type: 'object',
          },
          {
            properties: {
              run: {
                type: 'string',
              },
            },
            type: 'object',
          },
        ],
      },
      type: 'array',
    },
    groups: {
      patternProperties: {
        '^.*$': {
          properties: {
            paths: {
              type: 'string',
            },
          },
          type: 'object',
        },
      },
      type: 'object',
    },
    points: {
      items: {
        properties: {
          path: {
            type: 'string',
          },
        },
        type: 'object',
      },
      type: 'array',
    },
  },
  type: 'object',
};

describe('configurationPage', () => {
  it.effect("names a record's values `<name>`", () => {
    return Effect.gen(function* () {
      const page = yield* configurationPage({
        checks: [],
        commands: [],
        configuration,
        exitCodes: [],
        globalFlags: [],
      });

      assert.include(page.text, '## `groups.<name>`');
    });
  });

  it.effect("says which alternative of an array's elements a section is, and nothing for elements of one kind", () => {
    return Effect.gen(function* () {
      const page = yield* configurationPage({
        checks: [],
        commands: [],
        configuration,
        exitCodes: [],
        globalFlags: [],
      });

      assert.include(page.text, '## `checks[]`, an entry');
      assert.include(page.text, '## `checks[]`, a Check written in code');
      assert.include(page.text, '## `points[]`\n');
    });
  });
});
