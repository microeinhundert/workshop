import { Effect } from 'effect';

import { exportedErrorName } from '#src/shared/lib/reported-errors.ts';
import { WidgetFailureTelemetry } from '#src/shared/lib/widget-failure-telemetry.ts';
import { WidgetFailureReceiptSchema, type WidgetFailureReport } from '#src/shared/model/widget-failure-report.ts';

/**
 * The receipt of every report.
 */
const RECEIVED = WidgetFailureReceiptSchema.make({
  received: true,
});

/**
 * Receives a failure the widget reported from the host's frame: logs it as `studio_widget_failure` with its attributes,
 * its source and its type as `exportedErrorName` names it, and sends it on through `WidgetFailureTelemetry`.
 */
export const receiveWidgetFailure = Effect.fnUntraced(function* (report: WidgetFailureReport) {
  yield* Effect.logError('studio_widget_failure').pipe(
    Effect.annotateLogs({
      ...report.attributes,
      errorType: exportedErrorName(report.errorType),
      source: report.source,
    }),
  );

  const widgetFailureTelemetry = yield* WidgetFailureTelemetry;
  yield* widgetFailureTelemetry(report);

  return RECEIVED;
});
