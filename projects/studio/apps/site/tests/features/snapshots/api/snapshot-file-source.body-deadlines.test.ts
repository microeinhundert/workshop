import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Array, Duration, Effect, Exit, Fiber, Option, Queue } from 'effect';
import { TestClock } from 'effect/testing';

import { type ControlledBody, controlledBody } from '#tests/helpers/controlled-body.ts';
import { bytesOf, fetchOriginal } from '#tests/helpers/snapshot-file-fetching.ts';

/**
 * A 16 byte chunk.
 */
const CHUNK = new Uint8Array(16);

/**
 * Starts reading the file of a body the test controls, answered as a JPEG; the read runs in a fiber of its own.
 */
const readingControlled = Effect.fnUntraced(function* () {
  const controlled = yield* controlledBody();

  const fetch = respondWith(() => {
    return new Response(controlled.body, {
      headers: {
        'content-type': 'image/jpeg',
      },
    });
  });

  const file = yield* fetchOriginal(fetch);
  const reading = yield* bytesOf(file).pipe(Effect.exit, Effect.forkChild);

  return {
    controlled,
    reading,
  };
});

/**
 * Lets a chunk arrive after the given wait: the body is read, the time passes, and the chunk is sent.
 */
const chunkAfter = Effect.fnUntraced(function* (controlled: ControlledBody, wait: Duration.Duration) {
  yield* Queue.take(controlled.pulled);
  yield* Effect.yieldNow;
  yield* TestClock.adjust(wait);
  yield* controlled.send(CHUNK);
});

/**
 * A failure that names its class.
 */
interface Tagged {
  readonly _tag: string;
}

/**
 * The tag of the failure a read ended with, none when it ended otherwise.
 */
const failureTag = <Success, Failure extends Tagged>(exit: Exit.Exit<Success, Failure>) => {
  return Option.map(Exit.findErrorOption(exit), (failure) => {
    return failure._tag;
  });
};

describe('Snapshot file body deadlines', () => {
  it.effect('starts the five minutes of the whole body when its stream is read, not when the file is opened', () => {
    return Effect.gen(function* () {
      const controlled = yield* controlledBody();

      const fetch = respondWith(() => {
        return new Response(controlled.body, {
          headers: {
            'content-type': 'image/jpeg',
          },
        });
      });

      const file = yield* fetchOriginal(fetch);
      yield* TestClock.adjust(Duration.minutes(4));
      const reading = yield* bytesOf(file).pipe(Effect.exit, Effect.forkChild);

      yield* Effect.forEach(
        Array.range(1, 7),
        () => {
          return chunkAfter(controlled, Duration.seconds(10));
        },
        {
          concurrency: 1,
        },
      );

      // Five minutes ten seconds after the file was opened, the body still asks for its next chunk.
      yield* Queue.take(controlled.pulled);
      yield* Effect.yieldNow;
      yield* TestClock.adjust(Duration.minutes(4));
      const exit = yield* Fiber.join(reading);

      assert.deepStrictEqual(failureTag(exit), Option.some('SnapshotDownloadFailedError'));
    });
  });

  it.effect('cuts off a body that stalls for 15 seconds between two chunks as not delivered', () => {
    return Effect.gen(function* () {
      const { controlled, reading } = yield* readingControlled();

      yield* chunkAfter(controlled, Duration.zero);
      yield* Queue.take(controlled.pulled);
      yield* Effect.yieldNow;
      yield* TestClock.adjust(Duration.seconds(15));
      const exit = yield* Fiber.join(reading);

      assert.deepStrictEqual(failureTag(exit), Option.some('SnapshotDownloadFailedError'));
    });
  });

  it.effect('keeps streaming a body whose chunks arrive every 10 seconds, past 15 seconds in all', () => {
    return Effect.gen(function* () {
      const { controlled, reading } = yield* readingControlled();

      yield* Effect.forEach(
        Array.range(1, 4),
        () => {
          return chunkAfter(controlled, Duration.seconds(10));
        },
        {
          concurrency: 1,
        },
      );
      yield* Queue.take(controlled.pulled);
      yield* controlled.end;
      const exit = yield* Fiber.join(reading);

      assert.isTrue(Exit.isSuccess(exit));
    });
  });

  it.effect('cuts off a body that trickles a chunk every 10 seconds past five minutes in all', () => {
    return Effect.gen(function* () {
      const { controlled, reading } = yield* readingControlled();

      yield* Effect.forEach(
        Array.range(1, 29),
        () => {
          return chunkAfter(controlled, Duration.seconds(10));
        },
        {
          concurrency: 1,
        },
      );
      yield* Queue.take(controlled.pulled);
      yield* Effect.yieldNow;
      yield* TestClock.adjust(Duration.seconds(10));
      const exit = yield* Fiber.join(reading);

      assert.deepStrictEqual(failureTag(exit), Option.some('SnapshotDownloadFailedError'));
    });
  });
});
