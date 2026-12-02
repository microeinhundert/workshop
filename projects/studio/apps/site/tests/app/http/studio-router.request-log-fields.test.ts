import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, String } from 'effect';

import { studio, type Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The fields of one request's log entry.
 */
const RequestLog = Schema.Struct({
  annotations: Schema.Struct({
    durationMs: Schema.Finite,
    method: Schema.String,
    status: Schema.Finite,
  }),
  message: Schema.Literal('studio_request'),
});

/**
 * Decodes the log lines of requests.
 */
const decodeRequestLog = Schema.decodeUnknownEffect(Schema.fromJsonString(RequestLog));

/**
 * The request log entries of the requests a fixture served.
 */
const requestLogs = Effect.fnUntraced(function* (fixture: Studio) {
  const lines = yield* fixture.loggedLines('info');

  return yield* Effect.forEach(
    Array.filter(lines, String.includes('studio_request')),
    (line) => {
      return decodeRequestLog(line);
    },
    {
      concurrency: 1,
    },
  );
});

describe('Request log fields', () => {
  it.effect('logs the method, status and duration of every request, early rejections and 404s included', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.get('/library');
      yield* fixture.get('/unknown');
      yield* fixture.request('/actions/connection', {
        requestOrigin: 'https://untrusted.example',
      });
      yield* fixture.get('/library', {
        user: null,
      });

      const logs = yield* requestLogs(fixture);

      assert.deepStrictEqual(
        Array.map(logs, ({ annotations }) => {
          return [annotations.method, annotations.status];
        }),
        [
          ['GET', 200],
          ['GET', 404],
          ['POST', 403],
          ['GET', 401],
        ],
      );
      assert.isTrue(
        Array.every(logs, ({ annotations }) => {
          return annotations.durationMs >= 0;
        }),
      );
    });
  });
});
