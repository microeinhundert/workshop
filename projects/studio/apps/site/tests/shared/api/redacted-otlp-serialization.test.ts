import { assert, describe, it } from '@effect/vitest';
import { Context, Effect, Layer, Predicate } from 'effect';
import { type OtlpLogger, OtlpSerialization } from 'effect/observability';

import { redactedOtlpSerialization } from '#src/shared/api/redacted-otlp-serialization.ts';

/**
 * A detail a failure may carry that must never leave the Worker.
 */
const SECRET = 'https://provider.example/prompt?key=secret';

/**
 * One log record that carries a cause: its message and stack hold the {@link SECRET}, and its type a name of its own.
 */
const logRecordWithCause = (exceptionType: string): NonNullable<OtlpLogger.LogsData['resourceLogs'][number]['scopeLogs'][number]['logRecords']>[number] => {
  return {
    attributes: [
      {
        key: 'requestId',
        value: {
          stringValue: 'request-1',
        },
      },
      {
        key: 'exception.type',
        value: {
          stringValue: exceptionType,
        },
      },
      {
        key: 'exception.message',
        value: {
          stringValue: SECRET,
        },
      },
      {
        key: 'exception.stacktrace',
        value: {
          stringValue: SECRET,
        },
      },
    ],
    droppedAttributesCount: 0,
    observedTimeUnixNano: '0',
    timeUnixNano: '0',
  };
};

/**
 * The body the redacted serialization writes for a log record with a cause of the given type, beside a scope with no
 * records.
 */
const serializedLogs = Effect.fnUntraced(function* (exceptionType: string) {
  const services = yield* Layer.build(redactedOtlpSerialization);
  const serialization = Context.get(services, OtlpSerialization.OtlpSerialization);

  const body = serialization.logs({
    resourceLogs: [
      {
        scopeLogs: [
          {
            logRecords: [logRecordWithCause(exceptionType)],
          },
          {},
        ],
      },
    ],
  });

  if (!Predicate.isTagged(body, 'Uint8Array')) {
    return '';
  }

  return new TextDecoder().decode(body.body);
});

describe('Redacted OTLP serialization', () => {
  it.effect("writes a log record's attributes without its cause's message or stack", () => {
    return Effect.gen(function* () {
      const body = yield* serializedLogs('TypeError');

      assert.include(body, 'request-1');
      assert.include(body, '"TypeError"');
      assert.notInclude(body, 'provider.example');
    });
  });

  it.effect("names a cause's type Unknown when it is neither a built-in class nor a Studio failure", () => {
    return Effect.gen(function* () {
      const body = yield* serializedLogs(SECRET);

      assert.include(body, '"Unknown"');
      assert.notInclude(body, 'provider.example');
    });
  });

  it.effect("keeps the tag of a Studio failure as its cause's type", () => {
    return Effect.gen(function* () {
      const body = yield* serializedLogs('NotFoundError');

      assert.include(body, '"NotFoundError"');
    });
  });
});
