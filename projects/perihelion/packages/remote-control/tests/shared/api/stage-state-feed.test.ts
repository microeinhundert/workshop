import { assert, describe, it } from '@effect/vitest';
import { Array, Deferred, Duration, Effect, Fiber, PubSub, Ref, Stream } from 'effect';

import { stageStateFeedOf } from '#src/shared/api/stage-state-feed.ts';
import { RemoteControlPushes } from '#src/shared/model/remote-control-pushes.ts';

/**
 * How long a reader that joins is given to post before the test opens the gate; a post that does not wait for the
 * unsubscribe in flight is sent within it.
 */
const JOINING = Duration.millis(50);

/**
 * A connection whose posts the test records in the order the stage would read them, holding `stage.unsubscribe` at a
 * gate the test opens: `unsubscribing` settles once that post has begun.
 */
const gatedPushes = Effect.gen(function* () {
  const gate = yield* Deferred.make<void>();
  const unsubscribing = yield* Deferred.make<void>();
  const posted = yield* Ref.make<readonly string[]>([]);
  const pushed = yield* PubSub.unbounded<string>();

  /**
   * Records a post, an unsubscribe only once the gate opens.
   */
  const post = Effect.fnUntraced(function* (messageName: string) {
    if (messageName === 'stage.unsubscribe') {
      yield* Deferred.succeed(unsubscribing, undefined);
      yield* Deferred.await(gate);
    }

    yield* Ref.update(posted, Array.append(messageName));
  });

  return {
    open: Deferred.succeed(gate, undefined),
    posted: Ref.get(posted),
    remoteControlPushes: RemoteControlPushes.of({
      closed: Effect.never,
      post,
      subscribe: PubSub.subscribe(pushed),
    }),
    unsubscribing: Deferred.await(unsubscribing),
  };
});

/**
 * The posts recorded, once there are as many as given.
 */
const postedCount = (posted: Effect.Effect<readonly string[]>, count: number) => {
  return posted.pipe(
    Effect.filterOrFail((names) => {
      return names.length === count;
    }),
    Effect.eventually,
    Effect.timeout(Duration.seconds(3)),
  );
};

describe('The stage’s state feed', () => {
  it.live('sends a reader that joins while the last one leaves its subscribe after that unsubscribe, and stays subscribed', () => {
    return Effect.gen(function* () {
      const connection = yield* gatedPushes;
      const stageStateFeed = yield* stageStateFeedOf(connection.remoteControlPushes, Effect.void);
      const leaving = yield* stageStateFeed.states.pipe(Stream.runDrain, Effect.forkChild);

      yield* postedCount(connection.posted, 1);

      // The last reader leaves; its unsubscribe waits at the gate while the next reader joins.
      const left = yield* Effect.forkChild(Fiber.interrupt(leaving));

      yield* connection.unsubscribing;

      const joining = yield* stageStateFeed.states.pipe(Stream.runDrain, Effect.forkChild);

      yield* Effect.sleep(JOINING);
      yield* connection.open;
      yield* Fiber.join(left);

      const posted = yield* postedCount(connection.posted, 3);

      yield* Fiber.interrupt(joining);

      assert.deepStrictEqual(posted, ['stage.subscribe', 'stage.unsubscribe', 'stage.subscribe']);
    });
  });
});
