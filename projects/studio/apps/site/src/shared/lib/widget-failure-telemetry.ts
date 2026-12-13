import { Context, Effect, Function } from 'effect';

import type { WidgetFailureReport } from '#src/shared/model/widget-failure-report.ts';

/**
 * Sends a failure the widget reported to a telemetry backend; it never fails, since a report that cannot be sent is
 * dropped. The default sends nothing; the platform provides the Sentry adapter
 * (`src/shared/api/sentry-widget-failures.ts`).
 */
export const WidgetFailureTelemetry = Context.Reference<(report: WidgetFailureReport) => Effect.Effect<void>>('@microeinhundert/studio-site/shared/lib/widget-failure-telemetry/WidgetFailureTelemetry', {
  defaultValue: Function.constant(Function.constant(Effect.void)),
});
