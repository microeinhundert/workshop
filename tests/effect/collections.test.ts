import { expect, it } from '@effect/vitest';
import { Effect, HashSet, Result, Stream } from 'effect';

import { requireUnvisitedRevision } from '@/features/generations/lib/guards';
import { readBounded } from '@/shared/api/byte-stream';
import { OperationError } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';

const transportFailure = (cause: unknown) => {
  return new OperationError('Transfer failed', { cause });
};

const acceptAnySize = () => {
  return Result.succeed(undefined);
};

// Test bodies are named generators so the lint rule recognizes their expectations as function-scoped.
const preservesFragmentedByteOrder = function* () {
  const fragments = Array.from({ length: 10_000 }, (_, index) => {
    return Uint8Array.of(index % 256);
  });
  const bytes = yield* readBounded(Stream.fromIterable(fragments), acceptAnySize, transportFailure);
  expect([...bytes]).toStrictEqual(
    fragments.map((fragment) => {
      return fragment[0];
    }),
  );
};

const retainsTypedSizeFailure = function* () {
  const tooLarge = new OperationError('Too large');
  const rejectTooLarge = () => {
    return Result.fail(tooLarge);
  };
  const outcome = yield* Effect.result(readBounded(Stream.make(Uint8Array.of(1, 2)), rejectTooLarge, transportFailure));
  expect(Result.isFailure(outcome) && outcome.failure).toBe(tooLarge);
};

const keepsCallerTraversalBranch = function* () {
  const visited = HashSet.empty<string>();
  yield* Effect.fromResult(requireUnvisitedRevision(new GenerationRef('draft', 'request'), visited));
  expect(HashSet.size(visited)).toBe(0);
};

const rejectsRevisionCycle = function* () {
  const ref = new GenerationRef('draft', 'request');
  const visited = yield* Effect.fromResult(requireUnvisitedRevision(ref, HashSet.empty()));
  const outcome = requireUnvisitedRevision(ref, visited);
  expect(Result.isFailure(outcome) && outcome.failure._tag).toBe('ValidationError');
};

const boundsDistinctAncestry = () => {
  const visited = HashSet.fromIterable(
    Array.from({ length: 100 }, (_, index) => {
      return `prior-${index}`;
    }),
  );
  const outcome = requireUnvisitedRevision(new GenerationRef('draft', 'request'), visited);
  expect(Result.isFailure(outcome) && outcome.failure.message).toMatch(/too deep/u);
};

it.effect('preserves byte order across a highly fragmented download', () => {
  return Effect.gen(preservesFragmentedByteOrder);
});

it.effect('retains the typed size failure rather than rewriting it as a transport failure', () => {
  return Effect.gen(retainsTypedSizeFailure);
});

it.effect('does not mutate a caller-owned revision traversal branch', () => {
  return Effect.gen(keepsCallerTraversalBranch);
});

it.effect('rejects a revision cycle using its accumulated traversal state', () => {
  return Effect.gen(rejectsRevisionCycle);
});

it.effect('bounds ancestry traversal even when every revision is distinct', () => {
  return Effect.sync(boundsDistinctAncestry);
});
