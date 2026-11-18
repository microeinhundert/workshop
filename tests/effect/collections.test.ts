import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertMatch, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Effect, HashSet, Result, Stream } from 'effect';

import { requireUnvisitedRevision } from '@/features/generations/lib/guards';
import { readBounded } from '@/shared/api/byte-stream';
import { ValidationError } from '@/shared/model/domain-errors';
import { OperationError } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';

/**
 * Generation whose revision ancestry the traversal tests walk.
 */
const REF = new GenerationRef('draft', 'request');

/**
 * Maps a stream failure to the transport error the reader reports.
 */
const transportFailure = (cause: unknown) => {
  return new OperationError({ cause, message: 'Transfer failed' });
};

/**
 * Size guard that accepts every download.
 */
const acceptAnySize = () => {
  return Result.succeed(undefined);
};

/**
 * Single-byte fragments numbered 0 to 255, repeated.
 */
const fragments = (count: number) => {
  return Array.makeBy(count, (index) => {
    return Uint8Array.of(index % 256);
  });
};

/**
 * Ancestry of distinct prior revisions.
 */
const distinctAncestry = (count: number) => {
  return HashSet.fromIterable(
    Array.makeBy(count, (index) => {
      return `prior-${index}`;
    }),
  );
};

describe('Bounded byte streams', () => {
  it.effect('preserves byte order across a highly fragmented download', () => {
    return Effect.gen(function* () {
      const parts = fragments(10_000);
      const bytes = yield* readBounded(Stream.fromIterable(parts), acceptAnySize, transportFailure);
      deepStrictEqual(
        Array.fromIterable(bytes),
        Array.map(parts, ([byte]) => {
          return byte;
        }),
      );
    });
  });

  it.effect('retains the typed size failure rather than rewriting it as a transport failure', () => {
    const tooLarge = new OperationError({ message: 'Too large' });

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        readBounded(
          Stream.make(Uint8Array.of(1, 2)),
          () => {
            return Result.fail(tooLarge);
          },
          transportFailure,
        ),
      );

      strictEqual(failure, tooLarge);
    });
  });
});

describe('Revision traversal', () => {
  it.effect('does not mutate a caller-owned revision traversal branch', () => {
    return Effect.gen(function* () {
      const visited = HashSet.empty<string>();
      yield* Effect.fromResult(requireUnvisitedRevision(REF, visited));
      strictEqual(HashSet.size(visited), 0);
    });
  });

  it.effect('rejects a revision cycle using its accumulated traversal state', () => {
    return Effect.gen(function* () {
      const visited = yield* Effect.fromResult(requireUnvisitedRevision(REF, HashSet.empty()));
      assertInstanceOf(yield* Effect.flip(Effect.fromResult(requireUnvisitedRevision(REF, visited))), ValidationError);
    });
  });

  it.effect('bounds ancestry traversal even when every revision is distinct', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireUnvisitedRevision(REF, distinctAncestry(100))));
      assertMatch(failure.message, /too deep/u);
    });
  });
});
