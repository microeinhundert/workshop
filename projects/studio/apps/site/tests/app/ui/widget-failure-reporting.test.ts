import { assert, describe, it } from '@effect/vitest';
import { Effect, Fiber, Function, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { makeWidgetFailureReporter, MAX_WIDGET_REPORTS, REPORT_TIMEOUT } from '#src/app/ui/widget-failure-reporting.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { recordingBridge } from '#tests/helpers/recording-bridge.ts';
import { CAUGHT_FAILURE, reportCallFrom } from '#tests/helpers/widget-failures.ts';

describe('Widget failure reporting', () => {
  it.effect('sends the report of a failure to the tool that receives it, without its message', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();
      const report = yield* makeWidgetFailureReporter(bridge);

      yield* report('error', CAUGHT_FAILURE);

      assert.deepStrictEqual(MutableRef.get(requests), [reportCallFrom('error')]);
    });
  });

  it.effect('sends no more than the reports a widget may send', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();
      const report = yield* makeWidgetFailureReporter(bridge);

      yield* Effect.repeat(report('error', CAUGHT_FAILURE), {
        times: MAX_WIDGET_REPORTS + 4,
      });

      assert.strictEqual(MutableRef.get(requests).length, MAX_WIDGET_REPORTS);
    });
  });

  it.effect('drops a report the host does not take in time', () => {
    return Effect.gen(function* () {
      const { bridge } = recordingBridge({
        callTool: Function.constant(Effect.never),
      });

      const report = yield* makeWidgetFailureReporter(bridge);
      const reporting = yield* Effect.forkChild(report('effect', CAUGHT_FAILURE));

      yield* TestClock.adjust(REPORT_TIMEOUT);

      const reported = yield* Fiber.join(reporting);

      assert.isUndefined(reported);
    });
  });

  it.effect('succeeds when the host fails to deliver a report', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: Function.constant(
          Effect.fail(
            HostRequestFailed.make({
              message: 'The host is busy.',
            }),
          ),
        ),
      });

      const report = yield* makeWidgetFailureReporter(bridge);

      yield* report('unhandledrejection', CAUGHT_FAILURE);

      assert.strictEqual(MutableRef.get(requests).length, 1);
    });
  });
});
