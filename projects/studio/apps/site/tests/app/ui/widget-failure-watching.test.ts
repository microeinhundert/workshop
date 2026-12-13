import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Deferred, Effect, ErrorReporter, MutableRef, type Stream } from 'effect';

import { watchingWidgetFailures } from '#src/app/ui/widget-failure-watching.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import type { ToolCallSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { recordingBridge, SAVED_RESULT } from '#tests/helpers/recording-bridge.ts';
import { CAUGHT_FAILURE, reportCallFrom } from '#tests/helpers/widget-failures.ts';

/**
 * The event a window dispatches for a promise rejected with {@link CAUGHT_FAILURE} that nothing handled.
 */
class UnhandledRejection extends Event {
  readonly reason = CAUGHT_FAILURE;

  /**
   * An event of the `unhandledrejection` type.
   */
  constructor() {
    super('unhandledrejection');
  }
}

/**
 * Runs an app under the watcher of a window, over a bridge that records the widget's requests, until its first report
 * reaches the host; answers the requests it made.
 */
const firstReport = Effect.fnUntraced(function* (failureWindow: Stream.EventListener, app: Effect.Effect<void>) {
  const reported = yield* Deferred.make<typeof ToolCallSchema.Type>();

  const { bridge, requests } = recordingBridge({
    callTool: (call) => {
      return Deferred.succeed(reported, call).pipe(Effect.as(SAVED_RESULT));
    },
  });

  yield* app.pipe(watchingWidgetFailures(failureWindow), Effect.provideService(McpAppsBridge, bridge), Effect.forkChild);
  yield* Deferred.await(reported);

  return MutableRef.get(requests);
});

/**
 * An app that dispatches an event on the window once the watcher listens, then keeps running.
 */
const dispatching = (failureWindow: EventTarget, event: Event) => {
  return Effect.yieldNow.pipe(
    Effect.repeat({
      times: 2,
    }),
    Effect.andThen(
      Effect.sync(() => {
        failureWindow.dispatchEvent(event);
      }),
    ),
    Effect.andThen(Effect.never),
  );
};

describe('Widget failure watching', () => {
  it.effect("reports the window's uncaught error as an error", () => {
    return Effect.gen(function* () {
      const failureWindow = new EventTarget();

      const uncaught = new ErrorEvent('error', {
        error: CAUGHT_FAILURE,
      });

      const requests = yield* firstReport(failureWindow, dispatching(failureWindow, uncaught));

      assert.deepStrictEqual(requests, [reportCallFrom('error')]);
    });
  });

  it.effect("reports the window's unhandled rejection by its reason", () => {
    return Effect.gen(function* () {
      const failureWindow = new EventTarget();

      const requests = yield* firstReport(failureWindow, dispatching(failureWindow, new UnhandledRejection()));

      assert.deepStrictEqual(requests, [reportCallFrom('unhandledrejection')]);
    });
  });

  it.effect('reports a failure the app hands the error reporter as an effect failure', () => {
    return Effect.gen(function* () {
      const app = ErrorReporter.report(Cause.die(CAUGHT_FAILURE)).pipe(Effect.andThen(Effect.never));

      const requests = yield* firstReport(new EventTarget(), app);

      assert.deepStrictEqual(requests, [reportCallFrom('effect')]);
    });
  });

  it.effect('reports the defect the app ends with as an effect failure', () => {
    return Effect.gen(function* () {
      const requests = yield* firstReport(new EventTarget(), Effect.die(CAUGHT_FAILURE));

      assert.deepStrictEqual(Array.take(requests, 1), [reportCallFrom('effect')]);
    });
  });
});
