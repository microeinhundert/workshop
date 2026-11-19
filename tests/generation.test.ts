import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { resultKey } from './helpers/addresses.ts';
import { isStored, removeStored } from './helpers/bucket.ts';
import { studio } from './helpers/studio.ts';
import { readyOutcome } from './helpers/tool-results.ts';

describe('Generation submission', () => {
  it.effect('claims concurrent requests with the same ID only once', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      yield* Effect.all([fixture.tool('compose_generate', ref), fixture.tool('compose_generate', ref)], { concurrency: 'unbounded' });
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('does not resubmit a stored request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      yield* fixture.tool('compose_generate', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('returns the provider’s pending status when polling', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      expect((yield* fixture.tool('compose_poll', ref)).status).toBe('Pending');
    });
  });

  it.effect('does not submit a new job while polling', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      yield* fixture.tool('compose_poll', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('reuses the descriptor of an already cached result', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const first = yield* fixture.tool('compose_poll', ref).pipe(Effect.flatMap(readyOutcome));
      const second = yield* fixture.tool('compose_poll', ref).pipe(Effect.flatMap(readyOutcome));
      expect(second.result).toStrictEqual(first.result);
    });
  });

  it.effect('recovers a ready generation whose stored result is missing', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* removeStored(fixture.bucket, resultKey(ref));
      yield* fixture.tool('compose_poll', ref);
      expect(isStored(fixture.bucket, resultKey(ref))).toBe(true);
    });
  });

  it.effect('does not resubmit while repairing a missing result', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* removeStored(fixture.bucket, resultKey(ref));
      yield* fixture.tool('compose_poll', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });
});
