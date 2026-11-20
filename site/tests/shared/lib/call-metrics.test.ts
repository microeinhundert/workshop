import { describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { counted } from '#tests/helpers/metrics.ts';
import { measureToolCall } from '@/shared/lib/call-metrics';

/**
 * The state of a counter incremented once.
 */
const COUNTED_ONCE = { count: 1, incremental: true };

describe('Call metrics', () => {
  it.effect('counts tool calls by tool and outcome', () => {
    return Effect.gen(function* () {
      yield* measureToolCall('compose_create', Effect.void);
      yield* Effect.flip(measureToolCall('compose_create', Effect.fail('rejected')));

      const succeeded = yield* counted('studio_tool_calls', { outcome: 'success', tool: 'compose_create' });
      const failed = yield* counted('studio_tool_calls', { outcome: 'failure', tool: 'compose_create' });

      assertSome(succeeded, COUNTED_ONCE);
      assertSome(failed, COUNTED_ONCE);
    });
  });
});
