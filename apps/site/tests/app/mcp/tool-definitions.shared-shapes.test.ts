import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { toolContract } from '#tests/helpers/tool-contracts.ts';
import type { ToolName } from '#tests/helpers/tool-success.ts';

/**
 * Decodes a published JSON schema down to the shapes it defines once and references by name.
 */
const decodeDefinitions = Schema.decodeUnknownEffect(
  Schema.Struct({
    $defs: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * Decodes the published JSON schema of an object whose properties are all optional down to its properties.
 */
const decodeOptionalProperties = Schema.decodeUnknownEffect(
  Schema.Struct({
    properties: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * Published contract of the named tool; a tool the Studio does not publish fails the test.
 */
const contractOf = (name: ToolName) => {
  return Effect.flatMap(toolContract(name), Effect.fromOption);
};

describe('Shared shapes of the public tool contracts', () => {
  it.effect('defines the stage option once on the update tool and references it from a plain choice stage', () => {
    return Effect.gen(function* () {
      const update = yield* contractOf('compose_update');

      const { $defs } = yield* decodeDefinitions(update.inputSchema);
      const answers = yield* decodeOptionalProperties(update.inputSchema.properties?.answers);

      assert.containsAllKeys($defs, ['StageOption']);
      assert.deepStrictEqual(answers.properties.pose, {
        $ref: '#/$defs/StageOption',
      });
    });
  });

  it.effect('defines the shapes the read tool references in its output schema', () => {
    return Effect.gen(function* () {
      const read = yield* contractOf('compose_read');

      const { $defs } = yield* decodeDefinitions(read.outputSchema);

      assert.containsAllKeys($defs, ['ImageReference', 'StageCrop', 'StageOption']);
    });
  });
});
