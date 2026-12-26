import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { missingAt } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Fiber, Option, Predicate, PubSub, Ref, Schema, Stream } from 'effect';

import { type StageStateFeed, stageStateFeedOf } from '#src/shared/api/stage-state-feed.ts';
import { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControlPushes } from '#src/shared/model/remote-control-pushes.ts';
import { STATE_PUSH_TYPE } from '#src/shared/model/stage-object.ts';
import { changesPush, wholePush } from '#tests/helpers/state-pushes.ts';

/**
 * Writes a push as the text of its frame.
 */
const encodePush = Schema.encodeEffect(Schema.fromJsonString(Schema.JsonObject));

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
    publish: (push: Schema.JsonObject) => {
      return Effect.flatMap(encodePush(push), (text) => {
        return PubSub.publish(pushed, text);
      });
    },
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

/**
 * Reads as many states of a feed as given in a fiber of its own.
 */
const reading = ({ states }: StageStateFeed['Service'], count: number) => {
  return states.pipe(Stream.take(count), Stream.runCollect, Effect.timeout(Duration.seconds(3)), Effect.forkChild);
};

describe('The stage’s state feed', () => {
  it.live('lays the fields that changed over the state before them, each whole, an emptied one too', () => {
    return Effect.gen(function* () {
      const connection = yield* gatedPushes;
      const stageStateFeed = yield* stageStateFeedOf(connection.remoteControlPushes, Effect.void);
      const first = yield* reading(stageStateFeed, 1);

      yield* connection.open;
      yield* postedCount(connection.posted, 1);

      // Another reader keeps the subscription while the pushes come.
      const last = yield* stageStateFeed.states.pipe(
        Stream.takeUntil((state) => {
          return Predicate.hasProperty(state, 'Act') && state.Act === 2;
        }),
        Stream.runLast,
        Effect.timeout(Duration.seconds(3)),
        Effect.forkChild,
      );

      yield* connection.publish(
        wholePush({
          Act: 1,
          Screens: [{ Crossed: 1 }],
          View: 'Hall',
        }),
      );

      const whole = yield* Fiber.join(first);

      yield* connection.publish(
        changesPush({
          Screens: [{ Crossed: 0.5 }, { Crossed: 0 }],
        }),
      );
      yield* connection.publish(
        changesPush({
          Screens: [],
          View: 'Booth',
        }),
      );
      yield* connection.publish(
        changesPush({
          Act: 2,
        }),
      );

      const laidOver = yield* Fiber.join(last);

      assert.deepStrictEqual(whole, [
        {
          Act: 1,
          Screens: [{ Crossed: 1 }],
          View: 'Hall',
        },
      ]);
      assert.deepStrictEqual(
        laidOver,
        Option.some({
          Act: 2,
          Screens: [],
          View: 'Booth',
        }),
      );
    });
  });

  it.live('takes a whole state in place of the one before, not over it', () => {
    return Effect.gen(function* () {
      const connection = yield* gatedPushes;
      const stageStateFeed = yield* stageStateFeedOf(connection.remoteControlPushes, Effect.void);
      const read = yield* reading(stageStateFeed, 2);

      yield* connection.open;
      yield* postedCount(connection.posted, 1);
      yield* connection.publish(
        wholePush({
          Act: 1,
          View: 'Hall',
        }),
      );
      yield* Effect.sleep(JOINING);
      yield* connection.publish(
        wholePush({
          View: 'Booth',
        }),
      );

      const states = yield* Fiber.join(read);

      assert.deepStrictEqual(states, [{ Act: 1, View: 'Hall' }, { View: 'Booth' }]);
    });
  });

  it.live('subscribes again once where changes come in a row with no state before them, and gives its readers no part of a state', () => {
    return Effect.gen(function* () {
      const connection = yield* gatedPushes;
      const stageStateFeed = yield* stageStateFeedOf(connection.remoteControlPushes, Effect.void);
      const read = yield* reading(stageStateFeed, 1);

      const stray = connection.publish(
        changesPush({
          View: 'Hall',
        }),
      );

      yield* connection.open;
      yield* postedCount(connection.posted, 1);
      yield* stray;
      yield* stray;
      yield* stray;
      yield* connection.publish(
        wholePush({
          Act: 1,
          View: 'Booth',
        }),
      );

      const states = yield* Fiber.join(read);
      const posted = yield* connection.posted;

      assert.deepStrictEqual(posted, ['stage.subscribe', 'stage.subscribe', 'stage.unsubscribe']);
      assert.deepStrictEqual(states, [{ Act: 1, View: 'Booth' }]);
    });
  });

  it.live('fails with RemoteAnswerUnreadable where a push does not say whether it is whole', () => {
    return Effect.gen(function* () {
      const connection = yield* gatedPushes;
      const stageStateFeed = yield* stageStateFeedOf(connection.remoteControlPushes, Effect.void);
      const read = yield* reading(stageStateFeed, 1);

      yield* connection.open;
      yield* postedCount(connection.posted, 1);
      yield* connection.publish({
        State: {},
        Type: STATE_PUSH_TYPE,
      });

      const failure = yield* Effect.flip(Fiber.join(read));

      deepStrictEqual(
        failure,
        RemoteAnswerUnreadable.make({
          message: `The stage pushed a state the client cannot read: ${missingAt(['Extent'])}`,
        }),
      );
    });
  });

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
