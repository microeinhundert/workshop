import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Layer, Option, Schema } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { errorAnswer } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * Fields of the structured error log the diagnostics test inspects.
 */
const ErrorLog = Schema.Struct({
  annotations: Schema.Struct({ errorType: Schema.String, method: Schema.String, requestId: Schema.String, route: Schema.String }),
  message: Schema.Literal('studio_request_defect'),
});

/**
 * The error lines of a crashed HTTP request: exactly one structured defect report.
 */
const decodeErrorLines = Schema.decodeUnknownEffect(Schema.Tuple([Schema.fromJsonString(ErrorLog)]));

/**
 * Fields of the structured error log a defective tool call writes: the only error line, with the tool's name.
 */
const ToolErrorLog = Schema.Struct({
  annotations: Schema.Struct({ errorType: Schema.Literal('TypeError'), requestId: Schema.String, tool: Schema.Literal('compose_create') }),
  message: Schema.Literal('studio_request_defect'),
});

/**
 * The error lines of a defective tool call: exactly one structured defect report.
 */
const decodeToolErrorLines = Schema.decodeUnknownEffect(Schema.Tuple([Schema.fromJsonString(ToolErrorLog)]));

/**
 * Random source that crashes with a defect whose message carries private data.
 */
const failingRandomBytes = () => {
  throw new TypeError('https://private.example/path?secret=key');
};

/**
 * Randomness that crashes with a message carrying private data.
 */
const FAILING_RANDOM = Layer.succeed(SecureRandom.SecureRandom, SecureRandom.make(failingRandomBytes));

/**
 * Connection form submission that crashes on a credential vault defect whose message carries private data.
 */
const crashingConnectionRequest = Effect.gen(function* () {
  const fixture = yield* studio({ replacements: FAILING_RANDOM });

  const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: TEST_KEY }), method: 'POST' });

  return { errorLines: yield* fixture.loggedLines('error'), response };
});

describe('Defect diagnostics', () => {
  it.effect('reports an MCP tool defect without its message or stack and correlates the error result', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({ replacements: FAILING_RANDOM });

      const failure = yield* fixture.toolError('compose_create');

      const [record] = yield* Effect.flatMap(fixture.loggedLines('error'), decodeToolErrorLines);
      const lines = yield* fixture.everyLoggedLine;
      assert.include(failure.message, record.annotations.requestId);
      assert.notMatch(Array.join(lines, '\n'), /secret|private\.example|defect-response/u);
    });
  });

  it.effect('logs a sanitized cause and correlates the safe 500 response', () => {
    return Effect.gen(function* () {
      const { errorLines: lines, response } = yield* crashingConnectionRequest;

      const [record] = yield* decodeErrorLines(lines);
      assert.strictEqual(record.annotations.requestId, response.headers.get('x-request-id'));
      assert.strictEqual(record.annotations.errorType, 'TypeError');
      assert.strictEqual(record.annotations.route, '/actions/connection');
      assert.notMatch(Array.join(lines, '\n'), /secret|private\.example|key/u);
    });
  });

  it.effect('answers a defect with an opaque JSON error body carrying only its request id', () => {
    return Effect.gen(function* () {
      const { response } = yield* crashingConnectionRequest;

      const answer = yield* errorAnswer(response);
      const requestId = yield* Effect.fromOption(Option.fromNullishOr(response.headers.get('x-request-id')));
      assert.deepStrictEqual(answer, { body: { error: 'Studio request failed', requestId }, status: 500 });
    });
  });
});
