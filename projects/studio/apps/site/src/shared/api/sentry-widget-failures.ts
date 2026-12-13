import { captureEvent, type SentryStackFrame, stackFramesOf, withExtra, withTags } from '@microeinhundert/sentry';
import { Array, Effect, Layer, pipe, Struct } from 'effect';

import { WidgetFailureTelemetry } from '#src/shared/lib/widget-failure-telemetry.ts';
import type { WidgetFailureReport } from '#src/shared/model/widget-failure-report.ts';

/**
 * A frame of the widget's stack as Sentry receives it: the widget's own code, since its bundle inlines every
 * dependency, and without its file, whose URL is the host's sandbox.
 */
const widgetFrameOf = (frame: SentryStackFrame): SentryStackFrame => {
  return {
    ...pipe(frame, Struct.omit(['filename'])),
    inApp: true,
  };
};

/**
 * The error event of a widget failure: one unhandled exception of its type with the frames of its stack, the
 * mechanism naming where the widget caught it.
 */
const eventOf = (report: WidgetFailureReport) => {
  return {
    exception: {
      values: [
        {
          mechanism: {
            handled: false,
            type: `widget.${report.source}`,
          },
          stacktrace: {
            frames: Array.map(stackFramesOf(report.stack ?? ''), widgetFrameOf),
          },
          type: report.errorType,
        },
      ],
    },
  };
};

/**
 * Sends a widget failure to the request's Sentry project as an error event tagged `surface: widget` and its source,
 * with its attributes as the event's extra data.
 */
const captureWidgetFailure = (report: WidgetFailureReport) => {
  return captureEvent(eventOf(report)).pipe(
    withTags({
      surface: 'widget',
      widgetSource: report.source,
    }),
    withExtra(report.attributes ?? {}),
    Effect.asVoid,
  );
};

/**
 * Sends the widget's failures to Sentry through the client each request's telemetry provides
 * (`src/shared/api/sentry-telemetry.ts`).
 */
export const sentryWidgetFailuresLayer = Layer.succeed(WidgetFailureTelemetry, captureWidgetFailure);
