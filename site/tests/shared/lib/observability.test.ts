import { describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { expect } from 'vite-plus/test';

import { counted } from '#tests/helpers/metrics.ts';
import { measureToolCall } from '@/shared/lib/observability';

describe('Studio metrics', () => {
  it.effect('counts tool calls by tool and outcome', () => {
    return Effect.gen(function* () {
      yield* measureToolCall('compose_create', Effect.void);
      yield* Effect.flip(measureToolCall('compose_create', Effect.fail('rejected')));
      const succeeded = yield* counted('studio_tool_calls', { outcome: 'success', tool: 'compose_create' });
      const failed = yield* counted('studio_tool_calls', { outcome: 'failure', tool: 'compose_create' });
      expect([succeeded, failed]).toStrictEqual([Option.some({ count: 1, incremental: true }), Option.some({ count: 1, incremental: true })]);
    });
  });
});
