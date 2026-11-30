import { assert, layer } from '@effect/vitest';
import { Effect, Record, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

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
 * Reads what `protocol schema` printed: one line, the JSON Schemas.
 */
const decodePrintedSchemas = Schema.decodeUnknownEffect(Schema.Tuple([PrintedSchemasSchema]));

/**
 * What `protocol schema` printed, read back as JSON.
 */
const printedSchemas = Effect.gen(function* () {
  yield* runHarnessKit(['protocol', 'schema'], Effect.succeed(''));

  const printed = yield* TestConsole.logLines;

  const [schemas] = yield* decodePrintedSchemas(printed);

  return schemas;
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Protocol command', (it) => {
  it.effect('prints the JSON Schema of a refusal, with every kind of refusal', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.strictEqual(schemas.protocol, 1);
      assert.deepNestedPropertyVal(schemas, 'refusal.$schema', 'https://json-schema.org/draft/2020-12/schema');
      assert.deepNestedPropertyVal(schemas, 'refusal.properties.error.properties.kind.enum', ['auth', 'invalid', 'network', 'not_found', 'unsupported']);
    });
  });

  it.effect('prints the input of an operation without one as an empty object', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepNestedPropertyVal(schemas, 'operations.capabilities.request.properties.input.type', 'object');
    });
  });

  it.effect('prints the request and response of every operation the kit calls', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepStrictEqual(Record.keys(schemas.operations), [
        'capabilities',
        'decide',
        'count',
        'search',
        'get_issue',
        'get_comments',
        'create_issue',
        'update',
        'transition',
        'link',
        'children',
        'find_recent',
        'rank',
        'active_sprint',
        'fields',
        'pr_get',
        'pr_list',
        'pr_threads',
        'pr_files',
        'compare',
        'pr_commits',
        'repo_get',
        'whoami',
        'classify_command',
        'resolve_project',
      ]);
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
