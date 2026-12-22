import { Context, Effect, Filter, Function, Option, Schema, Stream, SubscriptionRef, SynchronizedRef } from 'effect';

import type { StageRequestFailure } from '#src/shared/api/stage-calls.ts';
import type { RemoteControlPushes } from '#src/shared/model/remote-control-pushes.ts';
import { STATE_PUSH_TYPE, SUBSCRIBE_MESSAGE, UNSUBSCRIBE_MESSAGE } from '#src/shared/model/stage-object.ts';

/**
 * Reads a pushed message as a push of the stage's state, none for any other message the server pushes.
 */
const decodePush = Schema.decodeOption(
  Schema.fromJsonString(
    Schema.Struct({
      State: Schema.Json,
      Type: Schema.Literal(STATE_PUSH_TYPE),
    }),
  ),
);

/**
 * What a connection's feed of the stage's state offers.
 */
interface StageStateFeedPort {
  /**
   * The state the stage pushed last, as JSON: at once where a push has come and otherwise with the first, then each
   * later one, the newest next for a reader that falls behind. Fails with `RemoteControlUnreachable` once the
   * connection closes, or where it closed before the read began, and as the check of the stage's version does, before
   * anything is subscribed.
   */
  readonly states: Stream.Stream<Schema.Json, StageRequestFailure>;
}

/**
 * The stage's state as a WebSocket connection to its Remote Control pushes it, one feed per connection, shared by its
 * readers, since the stage subscribes a connection, not a reader (`webSocketRemoteControlLayer` builds it with the
 * connection).
 */
export class StageStateFeed extends Context.Service<StageStateFeed, StageStateFeedPort>()('@microeinhundert/perihelion-remote-control/shared/api/stage-state-feed/StageStateFeed') {}

/**
 * What a connection's feed holds: its messages to the stage, the state of the latest push (none before the first push
 * of a subscription), how many readers it has, and the check that the stage speaks the client's version.
 */
interface Feed {
  readonly latest: SubscriptionRef.SubscriptionRef<Option.Option<Schema.Json>>;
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

    return SubscriptionRef.set(feed.latest, Option.none()).pipe(Effect.andThen(feed.remoteControlPushes.post(SUBSCRIBE_MESSAGE)), Effect.as(1));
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
        // Last: a stage before it (`interruptWhen` among them) may hold a state of its own, which would come next.
        Stream.buffer({
          capacity: 1,
          strategy: 'sliding',
        }),
      ),
    ),
    Stream.unwrap,
  );
};

/**
 * The feed of a connection for the scope of its layer: it keeps the state of every push of the stage, and shares one
 * subscription among its readers, each of which runs the check of the stage's version first.
 */
export const stageStateFeedOf = Effect.fnUntraced(function* (remoteControlPushes: RemoteControlPushes['Service'], versionCheck: Feed['versionCheck']) {
  const messages = yield* remoteControlPushes.subscribe;

  const feed: Feed = {
    latest: yield* SubscriptionRef.make(Option.none<Schema.Json>()),
    readers: yield* SynchronizedRef.make(0),
    remoteControlPushes,
    versionCheck,
  };

  yield* Stream.fromSubscription(messages).pipe(
    Stream.filterMap(Filter.fromPredicateOption(decodePush)),
    Stream.runForEach((push) => {
      return SubscriptionRef.set(feed.latest, Option.some(push.State));
    }),
    Effect.forkScoped,
  );

  return StageStateFeed.of({
    states: statesOf(feed),
  });
});
