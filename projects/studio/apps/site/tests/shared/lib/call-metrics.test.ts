import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { withFreshMetrics } from '@microeinhundert/test-kit/features/logs/lib/metric-registry.ts';
import { counted } from '@microeinhundert/test-kit/features/logs/lib/metrics.ts';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { measureProviderCall, measureToolCall } from '#src/shared/lib/call-metrics.ts';

/**
 * The state of a counter incremented once.
 */
const COUNTED_ONCE = {
  count: 1,
  incremental: true,
};

// A test console per case, so each reads only what its own call logged.
layer(structuredLogs, {
  buildPerTest: true,
})('Call metrics', (it) => {
  it.effect('counts tool calls by tool and outcome', () => {
    return Effect.gen(function* () {
      yield* measureToolCall('compose_create', Effect.void);
      yield* Effect.flip(measureToolCall('compose_create', Effect.fail('rejected')));

      const succeeded = yield* counted('studio_tool_calls', {
        outcome: 'success',
        tool: 'compose_create',
      });

      const failed = yield* counted('studio_tool_calls', {
        outcome: 'failure',
        tool: 'compose_create',
      });

      assertSome(succeeded, COUNTED_ONCE);
      assertSome(failed, COUNTED_ONCE);
    }).pipe(withFreshMetrics);
  });

  it.effect('logs a finished tool call with its tool, outcome and duration', () => {
    return Effect.gen(function* () {
      const call = yield* Effect.forkScoped(measureToolCall('compose_create', Effect.sleep(Duration.millis(250))));
      yield* TestClock.adjust(Duration.millis(250));
      yield* Fiber.join(call);

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        {
          annotations: {
            durationMs: 250,
            outcome: 'success',
            tool: 'compose_create',
          },
          message: 'studio_tool_call',
        },
      ]);
    });
  });

  it.effect('logs a failed provider call with its operation and outcome', () => {
    return Effect.gen(function* () {
      yield* Effect.flip(measureProviderCall('submit', Effect.fail('rejected')));

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        {
          annotations: {
            durationMs: 0,
            operation: 'submit',
            outcome: 'failure',
          },
          message: 'studio_provider_call',
        },
      ]);
    });
  });

  it.effect('logs an interrupted call as interrupted', () => {
    return Effect.gen(function* () {
      const call = yield* Effect.forkScoped(measureProviderCall('poll', Effect.never));
      yield* TestClock.adjust(Duration.millis(40));
      yield* Fiber.interrupt(call);

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        {
          annotations: {
            durationMs: 40,
            operation: 'poll',
            outcome: 'interrupted',
          },
          message: 'studio_provider_call',
        },
      ]);
    });
  });
});
