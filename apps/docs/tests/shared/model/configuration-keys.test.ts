import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { configurationKeyProblems } from '#src/shared/model/configuration-keys.ts';

/**
 * A configuration's JSON Schema: a required `name`, a record of `lanes` whose values hold `approval`, and `targets`,
 * an array whose elements are one of two objects, the second with `distTags`.
 */
const DEMO_CONFIGURATION = {
  properties: {
    lanes: {
      patternProperties: {
        '^.*$': {
          properties: {
            approval: {
              type: 'boolean',
            },
          },
          type: 'object',
        },
      },
      type: 'object',
    },
    name: {
      type: 'string',
    },
    targets: {
      items: {
        anyOf: [
          {
            properties: {
              kind: {
                const: 'pages',
              },
            },
            type: 'object',
          },
          {
            properties: {
              distTags: {
                type: 'object',
              },
              kind: {
                const: 'npm',
              },
            },
            type: 'object',
          },
        ],
      },
      type: 'array',
    },
  },
  required: ['name'],
  type: 'object',
};

describe('configurationKeyProblems', () => {
  it('finds nothing wrong in a page that names only key paths and keys the configuration has', () => {
    const page = Array.join(['Set `lanes.prod.approval`, `lanes.<lane>.approval`, `targets[].distTags` and `targets[0].kind`.', 'The `distTags` key and the `name` key.', 'Other code: `release.config.ts`, `@acme/widgets@1.4.0`.'], '\n\n');

    assert.deepStrictEqual(configurationKeyProblems(DEMO_CONFIGURATION, page), []);
  });

  it('names each key path from a top-level key that leads nowhere and each named key the configuration lacks', () => {
    const page = Array.join(['Set `lanes.prod.reviewers`, `targets[].registry` and `name.first`.', 'The `channel` key.'], '\n\n');

    assert.sameMembers([...configurationKeyProblems(DEMO_CONFIGURATION, page)], ['no configuration key lanes.prod.reviewers', 'no configuration key targets[].registry', 'no configuration key name.first', 'no configuration key channel']);
  });
});
