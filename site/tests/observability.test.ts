import { describe, it } from '@effect/vitest';
import { Array, Effect, Metric, Option, Record, Redacted, String } from 'effect';
import { expect } from 'vite-plus/test';

import { measuredGenerator, measureToolCall } from '@/shared/lib/observability';
import { OperationError } from '@/shared/model/errors';
import type { ImageGenerator } from '@/shared/model/ports';

/**
 * A provider stub whose key check fails and whose other calls are never made.
 */
const REJECTING_PROVIDER: ImageGenerator = {
  download: () => {
    return Effect.die('unused');
  },
  poll: () => {
    return Effect.die('unused');
  },
  submit: () => {
    return Effect.die('unused');
  },
  verify: () => {
    return Effect.fail(OperationError.make({ message: 'Rejected key' }));
  },
};

/**
 * Whether two metric attribute sets are equal.
 */
const isSameAttributes = Record.makeEquivalence(String.Equivalence);

/**
 * The state of the counter with the given name and attributes, read from the current metric registry.
 */
const counted = Effect.fn('counted')(function* (name: string, attributes: Record.ReadonlyRecord<string, string>) {
  const snapshots = yield* Metric.snapshot;

  const match = Array.findFirst(snapshots, (snapshot) => {
    return snapshot.id === name && snapshot.type === 'Counter' && isSameAttributes(snapshot.attributes ?? {}, attributes);
  });

  return Option.map(match, (snapshot) => {
    return snapshot.state;
  });
});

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

  it.effect('counts provider calls by operation and outcome', () => {
    return Effect.gen(function* () {
      yield* Effect.flip(measuredGenerator(REJECTING_PROVIDER).verify(Redacted.make('key')));
      const failed = yield* counted('studio_provider_calls', { operation: 'verify', outcome: 'failure' });
      expect(failed).toStrictEqual(Option.some({ count: 1, incremental: true }));
    });
  });
});
