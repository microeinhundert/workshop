import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Record, String } from 'effect';

import type { foundBy } from '#src/shared/model/reading-rules.ts';
import { formatText } from '#tests/helpers/format-files.ts';

/**
 * Every rule that the reader refuses a file by: the type check asks for each.
 */
const READING_RULES = LookupTable.make<Parameters<typeof foundBy>[0], true>({
  'file-size': true,
  nesting: true,
  'no-empty-object': true,
  'one-key-once': true,
  'strict-json': true,
  'version-first': true,
});

layer(NodeServices.layer)('The rules that the reader refuses a file by', (it) => {
  it.effect('stand in the specification of the format', () => {
    return Effect.gen(function* () {
      const specification = yield* formatText('SPECIFICATION.md');

      const unstated = Array.filter(Record.keys(READING_RULES.entries), (rule) => {
        return !String.includes(specification, `- **${rule}**: `);
      });

      assert.deepStrictEqual(unstated, []);
    });
  });
});
