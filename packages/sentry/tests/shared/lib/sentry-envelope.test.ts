import { assert, describe, it } from '@effect/vitest';
import { Effect, Function } from 'effect';

import { dataCategoryOf, encodeEnvelope, SentryEnvelopeItem } from '#src/shared/lib/sentry-envelope.ts';
import type { SentryEvent } from '#src/shared/lib/sentry-event.ts';
import { SentryEventIdSchema, SentrySpanIdSchema, SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';
import type { SentryScrubber } from '#src/shared/lib/sentry-scrub.ts';
import { SENTRY_SDK } from '#src/shared/lib/sentry-sdk.ts';
import { linesOf } from '#tests/helpers/envelope-lines.ts';

/**
 * The id of the event of these tests.
 */
const EVENT_ID = SentryEventIdSchema.make('0123456789abcdef0123456789abcdef');

/**
 * The trace of the event of these tests.
 */
const TRACE_ID = SentryTraceIdSchema.make('fedcba9876543210fedcba9876543210');

/**
 * The sampling context of the trace of these tests.
 */
const SAMPLING_CONTEXT = {
  publicKey: 'key',
  sampled: 'true',
  traceId: TRACE_ID,
};

/**
 * The span of the event of these tests.
 */
const SPAN_ID = SentrySpanIdSchema.make('0123456789abcdef');

/**
 * An error event with every field an envelope renames.
 */
const EVENT: SentryEvent = {
  contexts: {
    runtime: {
      name: 'workerd',
    },
    trace: {
      spanId: SPAN_ID,
      traceId: TRACE_ID,
    },
  },
  eventId: EVENT_ID,
  exception: {
    values: [
      {
        mechanism: {
          handled: false,
          type: 'effect',
        },
        stacktrace: {
          frames: [
            {
              filename: 'app.js',
              inApp: true,
              lineno: 3,
            },
          ],
        },
        type: 'TypeError',
        value: 'x is undefined',
      },
    ],
  },
  level: 'error',
  platform: 'javascript',
  serverName: 'edge',
  timestamp: 1,
  user: {
    ipAddress: '{{auto}}',
  },
};

/**
 * The item of the error event.
 */
const EVENT_ITEM = SentryEnvelopeItem.Event({
  event: EVENT,
});

/**
 * An item of one structured log.
 */
const LOGS_ITEM = SentryEnvelopeItem.Logs({
  logs: [
    {
      attributes: {
        count: {
          type: 'integer',
          value: 2,
        },
      },
      body: 'hello',
      level: 'info',
      severityNumber: 9,
      timestamp: 2,
      traceId: TRACE_ID,
    },
  ],
});

/**
 * What replaces nothing.
 */
const KEEPING: SentryScrubber = {
  ownWords: {},
  scrub: Function.identity,
};

describe('Sentry envelope', () => {
  it.effect('writes the header, then a header and a payload line per item, in the key names Sentry reads', () => {
    return Effect.gen(function* () {
      const envelope = yield* encodeEnvelope(
        {
          header: {
            eventId: EVENT_ID,
            sdk: SENTRY_SDK,
            sentAt: '1970-01-01T00:00:01.000Z',
            trace: SAMPLING_CONTEXT,
          },
          items: [EVENT_ITEM, LOGS_ITEM],
        },
        KEEPING,
      );

      const lines = yield* linesOf(envelope);

      assert.deepStrictEqual(lines, [
        {
          event_id: EVENT_ID,
          sdk: SENTRY_SDK,
          sent_at: '1970-01-01T00:00:01.000Z',
          trace: {
            public_key: 'key',
            sampled: 'true',
            trace_id: TRACE_ID,
          },
        },
        {
          type: 'event',
        },
        {
          contexts: {
            runtime: {
              name: 'workerd',
            },
            trace: {
              span_id: SPAN_ID,
              trace_id: TRACE_ID,
            },
          },
          event_id: EVENT_ID,
          exception: {
            values: [
              {
                mechanism: {
                  handled: false,
                  type: 'effect',
                },
                stacktrace: {
                  frames: [
                    {
                      filename: 'app.js',
                      in_app: true,
                      lineno: 3,
                    },
                  ],
                },
                type: 'TypeError',
                value: 'x is undefined',
              },
            ],
          },
          level: 'error',
          platform: 'javascript',
          server_name: 'edge',
          timestamp: 1,
          user: {
            ip_address: '{{auto}}',
          },
        },
        {
          content_type: 'application/vnd.sentry.items.log+json',
          item_count: 1,
          type: 'log',
        },
        {
          ingest_settings: {
            infer_ip: 'never',
            infer_user_agent: 'never',
          },
          items: [
            {
              attributes: {
                count: {
                  type: 'integer',
                  value: 2,
                },
              },
              body: 'hello',
              level: 'info',
              severity_number: 9,
              timestamp: 2,
              trace_id: TRACE_ID,
            },
          ],
          version: 2,
        },
      ]);
    });
  });

  it.effect('marks a transaction item as a transaction', () => {
    return Effect.gen(function* () {
      const envelope = yield* encodeEnvelope(
        {
          header: {
            sdk: SENTRY_SDK,
            sentAt: '1970-01-01T00:00:01.000Z',
          },
          items: [
            SentryEnvelopeItem.Transaction({
              event: {
                eventId: EVENT_ID,
                platform: 'javascript',
                spans: [
                  {
                    spanId: SPAN_ID,
                    startTimestamp: 1,
                    timestamp: 2,
                    traceId: TRACE_ID,
                  },
                ],
                startTimestamp: 1,
                timestamp: 2,
                transaction: 'GET /',
                type: 'transaction',
              },
            }),
          ],
        },
        KEEPING,
      );

      const lines = yield* linesOf(envelope);

      assert.deepStrictEqual(lines[1], {
        type: 'transaction',
      });

      assert.deepStrictEqual(lines[2], {
        event_id: EVENT_ID,
        platform: 'javascript',
        spans: [
          {
            span_id: SPAN_ID,
            start_timestamp: 1,
            timestamp: 2,
            trace_id: TRACE_ID,
          },
        ],
        start_timestamp: 1,
        timestamp: 2,
        transaction: 'GET /',
        type: 'transaction',
      });
    });
  });

  it('names the data category Sentry rate-limits each item by', () => {
    assert.strictEqual(dataCategoryOf(EVENT_ITEM), 'error');
    assert.strictEqual(dataCategoryOf(LOGS_ITEM), 'log_item');

    assert.strictEqual(
      dataCategoryOf(
        SentryEnvelopeItem.Transaction({
          event: EVENT,
        }),
      ),
      'transaction',
    );
  });
});
