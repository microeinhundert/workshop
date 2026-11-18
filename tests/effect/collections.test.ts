import { expect, it } from '@effect/vitest';
import { Effect, HashSet, Result, Stream } from 'effect';
import { readBounded } from '../../worker/adapters/outbound/byte-stream.ts';
import { requireUnvisitedRevision } from '../../worker/application/guards.ts';
import { GenerationRef } from '../../worker/domain/identity.ts';
import { OperationError } from '../../worker/application/errors.ts';

const transportFailure = (cause: unknown) =>
  new OperationError('Transfer failed', { cause });

it.effect('preserves byte order across a highly fragmented download', () =>
  Effect.gen(function* () {
    const fragments = Array.from({ length: 10000 }, (_, index) =>
      Uint8Array.of(index % 256),
    );
    const bytes = yield* readBounded(
      Stream.fromIterable(fragments),
      () => Result.succeed(undefined),
      transportFailure,
    );
    expect(Array.from(bytes)).toEqual(fragments.map((fragment) => fragment[0]));
  }),
);
it.effect(
  'retains the typed size failure rather than rewriting it as a transport failure',
  () =>
    Effect.gen(function* () {
      const tooLarge = new OperationError('Too large');
      const outcome = yield* Effect.result(
        readBounded(
          Stream.make(Uint8Array.of(1, 2)),
          () => Result.fail(tooLarge),
          transportFailure,
        ),
      );
      expect(Result.isFailure(outcome) && outcome.failure).toBe(tooLarge);
    }),
);
it.effect('does not mutate a caller-owned revision traversal branch', () =>
  Effect.gen(function* () {
    const visited = HashSet.empty<string>();
    yield* Effect.fromResult(
      requireUnvisitedRevision(new GenerationRef('draft', 'request'), visited),
    );
    expect(HashSet.size(visited)).toBe(0);
  }),
);
it.effect('rejects a revision cycle using its accumulated traversal state', () =>
  Effect.gen(function* () {
    const ref = new GenerationRef('draft', 'request');
    const visited = yield* Effect.fromResult(
      requireUnvisitedRevision(ref, HashSet.empty()),
    );
    const outcome = requireUnvisitedRevision(ref, visited);
    expect(Result.isFailure(outcome) && outcome.failure._tag).toBe('ValidationError');
  }),
);
it.effect('bounds ancestry traversal even when every revision is distinct', () =>
  Effect.gen(function* () {
    const visited = HashSet.fromIterable(
      Array.from({ length: 100 }, (_, index) => `prior-${index}`),
    );
    const outcome = requireUnvisitedRevision(
      new GenerationRef('draft', 'request'),
      visited,
    );
    expect(Result.isFailure(outcome) && outcome.failure.message).toMatch(/too deep/);
  }),
);
