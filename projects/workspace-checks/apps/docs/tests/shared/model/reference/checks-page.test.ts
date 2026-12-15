import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checksPage } from '#src/shared/model/reference/checks-page.ts';
import type { ReferenceCheck } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * A constructor whose options carry no descriptions: an option of its own and an object whose key has none either.
 */
const undescribed: ReferenceCheck = {
  defaults: null,
  name: 'undescribed',
  options: {
    properties: {
      limit: {
        type: 'number',
      },
      lock: {
        properties: {
          file: {
            type: 'string',
          },
        },
        type: 'object',
      },
    },
    type: 'object',
  },
};

describe('checksPage', () => {
  it.effect('writes a dash for the default and the description of an option and an object key that have none', () => {
    return Effect.gen(function* () {
      const page = yield* checksPage({
        checks: [undescribed],
        commands: [],
        configuration: {},
        exitCodes: [],
        globalFlags: [],
      });

      assert.include(page.text, '## `undescribed`');
      assert.include(page.text, '| `limit` | `number` | — | — |');
      assert.include(page.text, '| `lock` | `object` | — | — |');
      assert.include(page.text, '| `lock.file` | `string` | — | — |');
    });
  });
});
