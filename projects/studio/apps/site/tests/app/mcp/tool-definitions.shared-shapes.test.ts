import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Predicate, Record, Schema, String } from 'effect';

import { publishedTools, toolContract } from '#tests/helpers/tool-contracts.ts';
import type { ToolName } from '#tests/helpers/tool-success.ts';

/**
 * Decodes a published JSON schema down to the excerpts it defines once and references by name.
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
 * Shortest JSON text of an object schema that counts as written out twice; a smaller one costs less than a name.
 */
const NAMEABLE_LENGTH = 200;

/**
 * How many characters of a repeated schema's JSON text the failure message quotes, enough to find the schema.
 */
const EXCERPT_LENGTH = 120;

/**
 * Decodes published JSON schemas as plain JSON.
 */
const decodeJson = Schema.decodeUnknownEffect(Schema.Array(Schema.Json));

/**
 * Encodes a published JSON schema as its JSON text.
 */
const encodeJsonText = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Whether a JSON value is the schema of an object.
 */
const isObjectSchema = Schema.is(
  Schema.Struct({
    type: Schema.Literal('object'),
  }),
);

/**
 * Whether a JSON value is a list.
 */
const isJsonList = (node: Schema.Json): node is Schema.JsonArray => {
  return Array.isArray(node);
};

/**
 * Whether a JSON value is an object.
 */
const isJsonObject = (node: Schema.Json): node is Schema.JsonObject => {
  return Predicate.isObject(node) && !Array.isArray(node);
};

/**
 * Every object schema a published JSON schema writes out, at any depth.
 */
const objectSchemas = (node: Schema.Json): readonly Schema.Json[] => {
  if (isJsonList(node)) {
    return Array.flatMap(node, objectSchemas);
  }

  if (isJsonObject(node)) {
    return [
      ...Array.filter([node], isObjectSchema),
      ...Array.flatMap(Record.values(node), (value) => {
        return objectSchemas(value);
      }),
    ];
  }

  return [];
};

/**
 * The large object schemas a published JSON schema writes out more than once, as their JSON text.
 */
const writtenTwice = Effect.fnUntraced(function* (schema: Schema.Json) {
  const texts = yield* Effect.forEach(
    objectSchemas(schema),
    (node) => {
      return encodeJsonText(node);
    },
    {
      concurrency: 1,
    },
  );

  const large = Array.filter(texts, (text) => {
    return text.length >= NAMEABLE_LENGTH;
  });

  return Array.filter(Array.dedupe(large), (text) => {
    return Predicate.isTupleOfAtLeast(
      Array.filter(large, (other) => {
        return other === text;
      }),
      2,
    );
  });
});

/**
 * Published contract of the named tool; a tool the Studio does not publish fails the test.
 */
const contractOf = (name: ToolName) => {
  return Effect.flatMap(toolContract(name), Effect.fromOption);
};

describe('Shared excerpts of the public tool contracts', () => {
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

  it.effect('writes no large object schema out twice in the input or output schema of any tool', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      const published = yield* decodeJson(
        Array.flatMap(tools, (tool) => {
          return [tool.inputSchema, tool.outputSchema];
        }),
      );

      const repeated = yield* Effect.forEach(published, writtenTwice, {
        concurrency: 1,
      });

      const excerpts = Array.map(Array.flatten(repeated), String.slice(0, EXCERPT_LENGTH));

      assert.isEmpty(excerpts, `An object schema of a tool is written out more than once, so it has no identifier: add .annotate({ identifier: 'Name' }) to the schema that starts with each of these (${Array.join(excerpts, ' | ')})`);
    });
  });

  it.effect('defines the excerpts the read tool references in its output schema', () => {
    return Effect.gen(function* () {
      const read = yield* contractOf('compose_read');

      const { $defs } = yield* decodeDefinitions(read.outputSchema);

      assert.containsAllKeys($defs, ['BoundingBox', 'GenerationRef', 'ImageReference', 'StageCrop', 'StageOption']);
    });
  });
});
