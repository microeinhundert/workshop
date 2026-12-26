import { Context, Effect, Filter, Function, Option, Ref, type Schema, Stream, SubscriptionRef, SynchronizedRef } from 'effect';

import type { StageRequestFailure } from '#src/shared/api/stage-calls.ts';
import { type PushedState, stateAfter, statePushOf, type StatePushRead } from '#src/shared/api/state-push.ts';
import type { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';
import type { RemoteControlPushes } from '#src/shared/model/remote-control-pushes.ts';
import { SUBSCRIBE_MESSAGE, UNSUBSCRIBE_MESSAGE } from '#src/shared/model/stage-object.ts';

/**
 * What a connection's feed of the stage's state offers.
 */
interface StageStateFeedPort {
  /**
   * The stage's whole state as the pushes give it, by its fields as JSON: at once where one has come and otherwise with
   * the first, then each later one, the newest next for a reader that falls behind. Fails with
   * `RemoteControlUnreachable` once the connection closes, or where it closed before the read began, with
   * `RemoteAnswerUnreadable` on a push of another shape, and as the check of the stage's version does, before anything
   * is subscribed.
   */
  readonly states: Stream.Stream<Schema.JsonObject, RemoteAnswerUnreadable | StageRequestFailure>;
}

/**
 * The stage's state as a WebSocket connection to its Remote Control pushes it, one feed per connection, shared by its
 * readers, since the stage subscribes a connection, not a reader (`webSocketRemoteControlLayer` builds it with the
 * connection).
 */
export class StageStateFeed extends Context.Service<StageStateFeed, StageStateFeedPort>()('@microeinhundert/perihelion-remote-control/shared/api/stage-state-feed/StageStateFeed') {}

/**
 * What a connection's feed holds: its messages to the stage, the state after the latest push (none before the first
 * push of a subscription), how many readers it has, whether it asked for the whole state again since the first of them
 * joined, and the check that the stage speaks the client's version.
 */
interface Feed {
  readonly hasAskedAgain: Ref.Ref<boolean>;
  readonly latest: SubscriptionRef.SubscriptionRef<Option.Option<PushedState>>;
  readonly readers: SynchronizedRef.SynchronizedRef<number>;
  readonly remoteControlPushes: RemoteControlPushes['Service'];
  readonly versionCheck: Effect.Effect<void, StageRequestFailure>;
}

/**
 * Counts a reader in, and subscribes the connection for the first, from a fresh state. The posts run inside the count's
 * update, which runs one at a time, so a subscribe after the last reader left is always sent after its unsubscribe.
 */
const join = (feed: Feed) => {
  return SynchronizedRef.updateEffect(feed.readers, (readers) => {
    if (readers > 0) {
      return Effect.succeed(readers + 1);
    }

    return SubscriptionRef.set(feed.latest, Option.none()).pipe(Effect.andThen(Ref.set(feed.hasAskedAgain, false)), Effect.andThen(feed.remoteControlPushes.post(SUBSCRIBE_MESSAGE)), Effect.as(1));
  });
};

/**
 * Counts a reader out, and unsubscribes the connection for the last: the stage keeps one subscription per connection, a
 * flag that one `stage.unsubscribe` clears. On a closed connection the post fails at once, unseen, since the stage
 * forgets a closed connection's subscription.
 */
const leave = (feed: Feed) => {
  return SynchronizedRef.updateEffect(feed.readers, (readers) => {
    if (readers > 1) {
      return Effect.succeed(readers - 1);
    }

    return Effect.ignore(feed.remoteControlPushes.post(UNSUBSCRIBE_MESSAGE)).pipe(Effect.as(0));
  });
};

/**
 * Subscribes the connection once more where it has readers, and only once however many changes come before the whole
 * state. The stage answers each `stage.subscribe` with its whole state, also a connection it already pushes to.
 */
const subscribeAgain = (feed: Feed) => {
  return SynchronizedRef.updateEffect(
    feed.readers,
    Effect.fnUntraced(function* (readers) {
      if (readers === 0) {
        return readers;
      }

      const hasAsked = yield* Ref.getAndSet(feed.hasAskedAgain, true);

      if (!hasAsked) {
        yield* Effect.ignore(feed.remoteControlPushes.post(SUBSCRIBE_MESSAGE));
      }

      return readers;
    }),
  );
};

/**
 * Keeps the state after a push. Changes can come with no state before them: those of a subscription that has ended,
 * still on their way when the next one begins. They are dropped, and the connection asks for the whole state.
 */
const keep = Effect.fnUntraced(function* (feed: Feed, push: StatePushRead) {
  const state = yield* SubscriptionRef.updateAndGet(feed.latest, (before) => {
    return stateAfter(before, push);
  });

  if (Option.isNone(state)) {
    yield* subscribeAgain(feed);
  }
});

/**
 * The state a reader of the feed reads: the latest at once where one has come, then each later one; a reader that falls
 * behind gets the newest next, not the states it missed. It subscribes only to a stage of the client's version, and
 * fails once the connection closes.
 */
const statesOf = (feed: Feed) => {
  const joined = Effect.acquireRelease(join(feed), () => {
    return leave(feed);
  });

  // A connection that closed fails at once, for the reason it closed.
  return Effect.raceFirst(feed.remoteControlPushes.closed, feed.versionCheck).pipe(
    Effect.andThen(joined),
    Effect.as(
      SubscriptionRef.changes(feed.latest).pipe(
        Stream.filterMap(Filter.fromPredicateOption(Function.identity)),
        Stream.interruptWhen(feed.remoteControlPushes.closed),
        // After what waits: a stage before it (`interruptWhen` among them) may hold a state of its own, which would
        // come next.
        Stream.buffer({
          capacity: 1,
          strategy: 'sliding',
        }),
        Stream.mapEffect(Effect.fromResult),
      ),
    ),
    Stream.unwrap,
  );
};

/**
 * The feed of a connection for the scope of its layer: it keeps the state after every push of the stage, and shares one
 * subscription among its readers, each of which runs the check of the stage's version first.
 */
export const stageStateFeedOf = Effect.fnUntraced(function* (remoteControlPushes: RemoteControlPushes['Service'], versionCheck: Feed['versionCheck']) {
  const messages = yield* remoteControlPushes.subscribe;

  const feed: Feed = {
    hasAskedAgain: yield* Ref.make(false),
    latest: yield* SubscriptionRef.make(Option.none<PushedState>()),
    readers: yield* SynchronizedRef.make(0),
    remoteControlPushes,
    versionCheck,
  };

  yield* Stream.fromSubscription(messages).pipe(
    Stream.filterMap(Filter.fromPredicateOption(statePushOf)),
    Stream.runForEach((push) => {
      return keep(feed, push);
    }),
    Effect.forkScoped,
  );

  return StageStateFeed.of({
    states: statesOf(feed),
  });
});
