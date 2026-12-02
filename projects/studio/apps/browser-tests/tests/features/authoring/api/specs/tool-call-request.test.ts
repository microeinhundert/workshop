import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { toolCallRequest } from '#src/features/authoring/api/specs/tool-call-request.ts';

/**
 * Reads a request body back as the JSON it is.
 */
const decodeBody = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The JSON a call of a tool posts.
 */
const posted = Effect.fnUntraced(function* (name: string, argumentsJson: string) {
  const body = yield* toolCallRequest({
    argumentsJson,
    name,
    protocolVersion: '2026-07-28',
  });

  return yield* decodeBody(body);
});

/**
 * The request a call of a tool is expected to post.
 */
const expected = (name: string, args: Schema.Json) => {
  return {
    id: 1,
    jsonrpc: '2.0',
    method: 'tools/call',
    params: {
      _meta: {
        'io.modelcontextprotocol/clientCapabilities': {},
        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      },
      arguments: args,
      name,
    },
  };
};

describe('Tool call request', () => {
  it.effect('names the tool and carries its arguments as JSON', () => {
    return Effect.gen(function* () {
      const request = yield* posted('compose_read', '{"draftId":"d1","count":2}');

      assert.deepStrictEqual(
        request,
        expected('compose_read', {
          count: 2,
          draftId: 'd1',
        }),
      );
    });
  });

  it.effect('escapes a name that holds a quote', () => {
    return Effect.gen(function* () {
      const request = yield* posted('say "hi"', '{}');

      assert.deepStrictEqual(request, expected('say "hi"', {}));
    });
  });

  it.effect('fails on arguments that are not JSON', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(posted('compose_read', '{"draftId":'));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });
});
