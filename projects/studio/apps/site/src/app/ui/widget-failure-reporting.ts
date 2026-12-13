import { Duration, Effect, Number, Ref, Schema } from 'effect';

import { readWidgetFailure } from '#src/app/ui/widget-failure-reading.ts';
import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { requestUnwritable } from '#src/shared/client/mcp-apps/mcp-apps-unwritable-request.ts';
import { WidgetFailureReportSchema, type WidgetFailureSource } from '#src/shared/model/widget-failure-report.ts';

/**
 * The app-only tool that receives the widget's failure reports and passes them on to Sentry.
 */
export const REPORT_TOOL = 'compose_report_widget_failure';

/**
 * The most reports one widget sends, so a failure that repeats in a loop does not flood the host or Sentry.
 */
export const MAX_WIDGET_REPORTS = 10;

/**
 * How long the widget waits for the host to take one report before it drops it, so a host that never answers holds up
 * neither the app's end nor the next report.
 */
export const REPORT_TIMEOUT = Duration.seconds(5);

/**
 * Reports a failure the widget caught; it never fails, since a report that cannot be sent in time is dropped.
 */
export type WidgetFailureReporter = (source: WidgetFailureSource, cause: unknown) => Effect.Effect<void>;

/**
 * Encodes a failure report as the tool reads it.
 */
const encodeReport = Schema.encodeEffect(WidgetFailureReportSchema);

/**
 * Sends the report of one failure to the tool through the host.
 */
const sendReport = Effect.fnUntraced(function* (bridge: McpAppsBridgePort, source: WidgetFailureSource, cause: unknown) {
  const report = yield* Effect.mapError(encodeReport(readWidgetFailure(source, cause)), requestUnwritable);

  yield* bridge.callTool({
    arguments: report,
    name: REPORT_TOOL,
  });
});

/**
 * The reporter of a widget's failures over its bridge to the host: each report goes to {@link REPORT_TOOL} with the
 * failure's type, where it was caught and its stack, never its message, up to {@link MAX_WIDGET_REPORTS}.
 */
export const makeWidgetFailureReporter = Effect.fnUntraced(function* (bridge: McpAppsBridgePort) {
  const sent = yield* Ref.make(0);

  /**
   * Sends the report of one failure unless the widget has sent {@link MAX_WIDGET_REPORTS} already.
   */
  const report: WidgetFailureReporter = Effect.fnUntraced(function* (source, cause) {
    const earlier = yield* Ref.getAndUpdate(sent, Number.increment);

    if (earlier >= MAX_WIDGET_REPORTS) {
      return;
    }

    yield* Effect.ignore(Effect.timeout(sendReport(bridge, source, cause), REPORT_TIMEOUT));
  });

  return report;
});
