import { assert, describe, it } from '@effect/vitest';
import { Effect, Ref } from 'effect';

import { receiveWidgetFailure } from '#src/app/mcp/widget-failures.ts';
import { WidgetFailureTelemetry } from '#src/shared/lib/widget-failure-telemetry.ts';
import { type WidgetFailureReport, WidgetFailureReportSchema } from '#src/shared/model/widget-failure-report.ts';
import { carries, onlyEnvelopeOf, runInRequest, WITH_DSN } from '#tests/helpers/sentry-requests.ts';

/**
 * A failure the widget caught in an effect, with no stack.
 */
const REPORT = WidgetFailureReportSchema.make({
  errorType: 'RangeError',
  source: 'effect',
});

describe('receiveWidgetFailure', () => {
  it.effect('hands the report to the widget failure telemetry and confirms its receipt', () => {
    return Effect.gen(function* () {
      const sent = yield* Ref.make<readonly WidgetFailureReport[]>([]);

      const receipt = yield* receiveWidgetFailure(REPORT).pipe(
        Effect.provideService(WidgetFailureTelemetry, (report) => {
          return Ref.update(sent, (reports) => {
            return [...reports, report];
          });
        }),
      );

      assert.deepStrictEqual(receipt, {
        received: true,
      });
      const reports = yield* Ref.get(sent);
      assert.deepStrictEqual(reports, [REPORT]);
    });
  });

  it.effect('logs a widget failure as studio_widget_failure', () => {
    return Effect.gen(function* () {
      const requests = yield* runInRequest(WITH_DSN, Effect.asVoid(receiveWidgetFailure(REPORT)));

      assert.isTrue(carries(onlyEnvelopeOf(requests, 'log'), 'studio_widget_failure'));
    });
  });
});
