import { assert, describe, it } from '@effect/vitest';
import { Context, Effect, Layer, Schema } from 'effect';

import { sentryWidgetFailuresLayer } from '#src/shared/api/sentry-widget-failures.ts';
import { WidgetFailureTelemetry } from '#src/shared/lib/widget-failure-telemetry.ts';
import { type WidgetFailureReport, WidgetFailureReportSchema } from '#src/shared/model/widget-failure-report.ts';
import { eventLineOf, onlyEnvelopeOf, runInRequest, WITH_DSN } from '#tests/helpers/sentry-requests.ts';

/**
 * A failure the widget caught in its global error handler, one frame deep, its message removed.
 */
const REPORT = WidgetFailureReportSchema.make({
  errorType: 'TypeError',
  source: 'error',
  stack: 'TypeError: \n    at render (https://sandbox.example/assets/widget.js:40:9)',
});

/**
 * The parts of the event line the tests read.
 */
const WidgetEventSchema = Schema.fromJsonString(
  Schema.Struct({
    exception: Schema.Struct({
      values: Schema.Array(
        Schema.Struct({
          mechanism: Schema.Struct({
            handled: Schema.Boolean,
            type: Schema.String,
          }),
          stacktrace: Schema.Struct({
            frames: Schema.Array(
              Schema.Struct({
                colno: Schema.Int,
                filename: Schema.optionalKey(Schema.String),
                function: Schema.String,
                in_app: Schema.Boolean,
                lineno: Schema.Int,
              }),
            ),
          }),
          type: Schema.String,
        }),
      ),
    }),
    extra: Schema.optionalKey(Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]))),
    tags: Schema.Record(Schema.String, Schema.String),
  }),
);

/**
 * Decodes the event line of an envelope.
 */
const decodeWidgetEvent = Schema.decodeUnknownEffect(WidgetEventSchema);

/**
 * Sends a report through the widget failure port that the Sentry adapter serves.
 */
const sendReport = Effect.fnUntraced(function* (report: WidgetFailureReport) {
  const services = yield* Layer.build(sentryWidgetFailuresLayer);
  const widgetFailureTelemetry = Context.get(services, WidgetFailureTelemetry);

  yield* widgetFailureTelemetry(report);
}, Effect.scoped);

describe('sentryWidgetFailuresLayer', () => {
  it.effect('sends a widget failure as an unhandled event of its own code, tagged with the widget surface, without file names', () => {
    return Effect.gen(function* () {
      const requests = yield* runInRequest(WITH_DSN, sendReport(REPORT));

      const event = yield* onlyEnvelopeOf(requests, 'event').pipe(eventLineOf, decodeWidgetEvent);
      assert.deepStrictEqual(event, {
        exception: {
          values: [
            {
              mechanism: {
                handled: false,
                type: 'widget.error',
              },
              stacktrace: {
                frames: [
                  {
                    colno: 9,
                    function: 'render',
                    in_app: true,
                    lineno: 40,
                  },
                ],
              },
              type: 'TypeError',
            },
          ],
        },
        tags: {
          surface: 'widget',
          widgetSource: 'error',
        },
      });
    });
  });

  it.effect('sends the attributes of a widget failure as the extra data of its event', () => {
    return Effect.gen(function* () {
      const attributes = {
        chosenSize: 4_000_000,
        hostError: 'TypeError',
      };

      const requests = yield* runInRequest(
        WITH_DSN,
        sendReport({
          ...REPORT,
          attributes,
        }),
      );

      const event = yield* onlyEnvelopeOf(requests, 'event').pipe(eventLineOf, decodeWidgetEvent);
      assert.deepStrictEqual(event.extra, attributes);
    });
  });
});
