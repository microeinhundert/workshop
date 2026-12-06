import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Predicate, Record, Schema } from 'effect';

import { publishedTools } from '#tests/helpers/tool-contracts.ts';

/**
 * Whether a JSON schema node describes image bytes or an image content block: a base64 or binary encoded string, an
 * object with a `data` property, or an object whose `type` is `image`.
 */
const isImageCarrier = Schema.is(
  Schema.Union([
    Schema.Struct({
      contentEncoding: Schema.String,
    }),
    Schema.Struct({
      properties: Schema.Struct({
        data: Schema.Json,
      }),
    }),
    Schema.Struct({
      properties: Schema.Struct({
        type: Schema.Struct({
          const: Schema.Literal('image'),
        }),
      }),
    }),
    Schema.Struct({
      properties: Schema.Struct({
        type: Schema.Struct({
          enum: Schema.Tuple([Schema.Literal('image')]),
        }),
      }),
    }),
  ]),
);

/**
 * Decodes a published JSON schema as plain JSON.
 */
const decodeJson = Schema.decodeUnknownEffect(Schema.Json);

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
  return Predicate.isObject(node);
};

/**
 * The values a JSON node holds directly: the items of a list, the properties of an object.
 */
const childrenOf = (node: Schema.Json): readonly Schema.Json[] => {
  if (isJsonList(node)) {
    return node;
  }

  if (isJsonObject(node)) {
    return Record.values(node);
  }

  return [];
};

/**
 * A JSON node and every node below it.
 */
const nodesOf = (node: Schema.Json): readonly Schema.Json[] => {
  return [node, ...Array.flatMap(childrenOf(node), nodesOf)];
};

describe('Output schemas of the published tools', () => {
  it.effect('describe no image content or image bytes, which reach the model only as image content of the result', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      const carrying = yield* Effect.filter(tools, (tool) => {
        return Effect.map(decodeJson(tool.outputSchema), (schema) => {
          return Array.some(nodesOf(schema), isImageCarrier);
        });
      });

      assert.deepStrictEqual(
        Array.map(carrying, (tool) => {
          return tool.name;
        }),
        [],
      );
    });
  });
});
