import { type Cause, Effect, ErrorReporter, Layer, Option, pipe, Queue, Schema, Stream, Struct } from 'effect';

import { makeWidgetFailureReporter, type WidgetFailureReporter } from '#src/app/ui/widget-failure-reporting.ts';
import { makeUnseenFailures, type UnseenFailures } from '#src/app/ui/widget-unseen-failures.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';

/**
 * What the widget reads of a window's `error` event: the error thrown past every handler.
 */
const readErrorEvent = Schema.decodeUnknownOption(
  Schema.Struct({
    error: Schema.Unknown,
  }),
);

/**
 * What the widget reads of a window's `unhandledrejection` event: the reason the promise was rejected with.
 */
const readRejectionEvent = Schema.decodeUnknownOption(
  Schema.Struct({
    reason: Schema.Unknown,
  }),
);

/**
 * Reports every uncaught error and every unhandled rejection of the window, each by the event that names its source.
 */
const reportUncaught = (failureWindow: Stream.EventListener, report: WidgetFailureReporter) => {
  const errors = Stream.fromEventListener(failureWindow, 'error').pipe(
    Stream.runForEach((event) => {
      return report('error', pipe(readErrorEvent(event), Option.map(Struct.get('error')), Option.getOrUndefined));
    }),
  );

  const rejections = Stream.fromEventListener(failureWindow, 'unhandledrejection').pipe(
    Stream.runForEach((event) => {
      return report('unhandledrejection', pipe(readRejectionEvent(event), Option.map(Struct.get('reason')), Option.getOrUndefined));
    }),
  );

  return Effect.all([errors, rejections], {
    concurrency: 'unbounded',
  });
};

/**
 * The app's error reporters with one more, which queues each failure of a reported cause that the widget has not
 * reported yet, as the value the cause carries: `ErrorReporter.make` hands its callback an error rebuilt from that
 * value, which keeps only the frames of a V8 stack.
 */
const queueingReporters = (reported: Queue.Queue<unknown>, unseenFailures: UnseenFailures) => {
  const queueing: ErrorReporter.ErrorReporter = {
    [ErrorReporter.TypeId]: ErrorReporter.TypeId,
    report: ({ cause }) => {
      Queue.offerAllUnsafe(reported, unseenFailures(cause));
    },
  };

  return ErrorReporter.layer([queueing], {
    mergeWithExisting: true,
  });
};

/**
 * Reports each failure of the cause the app ends with that the widget has not reported yet.
 */
const reportEnd = (report: WidgetFailureReporter, unseenFailures: UnseenFailures) => {
  return (cause: Cause.Cause<unknown>) => {
    return Effect.forEach(
      unseenFailures(cause),
      (failure) => {
        return report('effect', failure);
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  };
};

/**
 * Reports every failure the app's error reporters queue, and every uncaught failure of the window, for as long as the
 * app runs; listens to the window before it returns, so that the app's first failures are seen. That order holds
 * because the fork starts immediately and Effect 4.2.1 also starts immediately the fibers of a concurrent `Effect.all`
 * and of `Stream.fromEventListener`, which its documentation does not promise: the watching tests dispatch their events
 * as the app starts, and fail when the order breaks.
 */
const reportingFailures = (failureWindow: Stream.EventListener, report: WidgetFailureReporter, reported: Queue.Queue<unknown>) => {
  const queued = Stream.fromQueue(reported).pipe(
    Stream.runForEach((failure) => {
      return report('effect', failure);
    }),
  );

  return Effect.forkScoped(
    Effect.all([queued, reportUncaught(failureWindow, report)], {
      concurrency: 'unbounded',
    }),
    {
      startImmediately: true,
    },
  );
};

/**
 * Runs the widget's app while reporting its failures to the Studio over the host bridge (`makeWidgetFailureReporter`):
 * every failure its code hands `ErrorReporter.report` (as `ignoreCauseLogged` does), the cause the app itself ends
 * with, and the window's uncaught errors and unhandled rejections.
 */
export const watchingWidgetFailures = (failureWindow: Stream.EventListener) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(app: Effect.Effect<Success, Failure, Requirements>) {
    const mcpAppsBridge = yield* McpAppsBridge;
    const report = yield* makeWidgetFailureReporter(mcpAppsBridge);
    const reported = yield* Queue.unbounded<unknown>();
    const unseenFailures = makeUnseenFailures();
    const reporters = yield* Layer.build(queueingReporters(reported, unseenFailures));

    yield* reportingFailures(failureWindow, report, reported);

    return yield* app.pipe(Effect.provideContext(reporters), Effect.tapCause(reportEnd(report, unseenFailures)));
  }, Effect.scoped);
};
