import { assert, layer } from '@effect/vitest';
import { Effect, Record, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The top of what `protocol schema` prints: the JSON Schemas of each contract's operations, by contract and operation
 * name, beside the protocol version and the refusal.
 */
const PrintedSchemasSchema = Schema.fromJsonString(
  Schema.Struct({
    contracts: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Json)),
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

      assert.deepNestedPropertyVal(schemas, 'contracts.adapter.capabilities.request.properties.input.type', 'object');
    });
  });

  it.effect('prints the request and response of every operation the kit calls, by the contract that answers it', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepStrictEqual(
        Record.map(schemas.contracts, (operations) => {
          return Record.keys(operations);
        }),
        {
          adapter: ['capabilities'],
          forge: ['capabilities', 'pr_get', 'pr_list', 'pr_threads', 'pr_files', 'compare', 'pr_commits', 'repo_get', 'whoami', 'classify_command'],
          policy: ['decide'],
          project: ['resolve_project'],
          tracker: ['capabilities', 'count', 'search', 'get_issue', 'get_comments', 'create_issue', 'update', 'transition', 'link', 'children', 'find_recent', 'rank', 'active_sprint', 'fields', 'whoami'],
        },
      );
    });
  });

  it.effect("prints the tracker's capabilities with the fields a tracker adds, beside the ones every adapter answers", () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepNestedPropertyVal(schemas, 'contracts.adapter.capabilities.response.properties.output.required', ['operations']);
      // The tracker's capabilities are an identified record, which the response refers to in its definitions.
      assert.deepNestedPropertyVal(schemas, 'contracts.tracker.capabilities.response.properties.output', {
        $ref: '#/$defs/TrackerCapabilitiesEncoded',
      });
      assert.deepNestedPropertyVal(schemas, 'contracts.tracker.capabilities.response.$defs.TrackerCapabilitiesEncoded.required', ['cli_write_patterns', 'create_patterns', 'issue_url_template', 'key_pattern', 'mcp_write_tools', 'operations']);
    });
  });

  it.effect('requires the protocol version in every message', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepNestedPropertyVal(schemas, 'contracts.tracker.count.request.required', ['input', 'protocol']);
      assert.deepNestedPropertyVal(schemas, 'contracts.tracker.count.response.properties.protocol', {
        description: 'The version of the executable protocol the message follows; it is always `1`.',
        enum: [1],
        type: 'number',
      });
    });
  });

  it.effect('prints the hook call an external Policy decides in Claude Code names, told apart by hook_event_name', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepNestedPropertyVal(schemas, 'contracts.policy.decide.request.properties.input.anyOf[2].properties.hook_event_name', {
        enum: ['SessionStart'],
        type: 'string',
      });
      assert.deepNestedPropertyVal(schemas, 'contracts.policy.decide.request.properties.input.anyOf[2].required', ['hook_event_name', 'cwd', 'session_id', 'transcript_path']);
    });
  });

  it.effect('prints the Decision of an external Policy, a Deny needing its fix', () => {
    return Effect.gen(function* () {
      const schemas = yield* printedSchemas;

      assert.deepNestedPropertyVal(schemas, 'contracts.policy.decide.response.properties.output.properties.decision.anyOf[4]', {
        additionalProperties: true,
        properties: {
          _tag: {
            enum: ['Deny'],
            type: 'string',
          },
          facts: {
            additionalProperties: {
              type: 'string',
            },
            description: "The facts of the refusal an entry's `hint` may name as placeholders, by name without braces.",
            examples: [
              {
                key: 'OPS-12',
              },
            ],
            type: 'object',
          },
          fix: {
            description: 'The exact command or step that clears what the Policy objects to.',
            examples: ['Create a branch first with `git switch -c fix-checkout-total`.'],
            minLength: 1,
            type: 'string',
          },
          ownFix: {
            description: "Whether an option of the Policy itself wrote the fix, so that an entry's `hint` does not replace it.",
            type: 'boolean',
          },
          reason: {
            description: 'What is wrong with the tool call or the prompt.',
            examples: ['Committing on `main` is not allowed.'],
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
