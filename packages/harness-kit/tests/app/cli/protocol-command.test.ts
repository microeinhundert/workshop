import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option, Record, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';

/**
 * The top of what `protocol schema` prints: the JSON Schemas of each operation by name, beside the protocol version and
 * the refusal.
 */
const PrintedSchemasSchema = Schema.fromJsonString(
  Schema.Struct({
    operations: Schema.Record(Schema.String, Schema.Json),
    protocol: Schema.Json,
    refusal: Schema.Json,
  }),
);

/**
 * Reads what `protocol schema` printed.
 */
const decodePrintedSchemas = Schema.decodeUnknownEffect(PrintedSchemasSchema);

/**
 * What `protocol schema` printed last, read back as JSON; the suite shares its test console, so earlier cases' prints
 * come first.
 */
const printedSchemas = Effect.gen(function* () {
  yield* runHarnessKit(['protocol', 'schema'], Effect.succeed(''));

  const printed = yield* TestConsole.logLines;

  return yield* decodePrintedSchemas(Option.getOrElse(Array.last(printed), Function.constant('')));
});

layer(NodeServices.layer)('Protocol command', (it) => {
  it.effect('prints the JSON Schema of a refusal, with every kind of refusal', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.strictEqual(schemas.protocol, 1);
      assert.deepNestedPropertyVal(schemas, 'refusal.$schema', 'https://json-schema.org/draft/2020-12/schema');
      assert.deepNestedPropertyVal(schemas, 'refusal.properties.error.properties.kind.enum', ['auth', 'invalid', 'network', 'not_found', 'unsupported']);
    });
  });

  it.effect('prints the request and response of every operation the kit calls', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepStrictEqual(Record.keys(schemas.operations), ['capabilities', 'decide', 'count', 'search']);
    });
  });

  it.effect('requires the protocol version in every message', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepNestedPropertyVal(schemas, 'operations.count.request.required', ['input', 'protocol']);
      assert.deepNestedPropertyVal(schemas, 'operations.count.response.properties.protocol', {
        enum: [1],
        type: 'number',
      });
    });
  });

  it.effect('prints the Decision of an external Policy, a Deny needing its fix', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepNestedPropertyVal(schemas, 'operations.decide.response.properties.output.properties.decision.anyOf[4]', {
        additionalProperties: true,
        properties: {
          _tag: {
            enum: ['Deny'],
            type: 'string',
          },
          fix: {
            minLength: 1,
            type: 'string',
          },
          reason: {
            minLength: 1,
            type: 'string',
          },
        },
        required: ['_tag', 'fix', 'reason'],
        type: 'object',
      });
    });
  });
});
