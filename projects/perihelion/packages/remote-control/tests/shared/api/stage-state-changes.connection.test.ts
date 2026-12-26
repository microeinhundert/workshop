import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Deferred, Duration, Effect, Exit, Fiber, Layer, Schema, Scope, Stream, Struct } from 'effect';

import { stateChanges } from '#src/shared/api/stage-state-changes.ts';
import { RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';
import type { StageState } from '#src/shared/model/stage-state.ts';
import { sessionQuotes } from '#tests/helpers/session-quotes.ts';
import { stageStandIn } from '#tests/helpers/stand-in-stage.ts';
import { webSocketServicesIn, webSocketServicesTo } from '#tests/helpers/stand-in-web-socket.ts';
import { wholePush } from '#tests/helpers/state-pushes.ts';

/**
 * How long a run may take to settle before the test calls it hung.
 */
const SETTLING = Duration.seconds(3);

/**
 * Reads a push as an object of its state's fields, to change one.
 */
const decodePush = Schema.decodeUnknownEffect(
  Schema.Struct({
    State: Schema.JsonObject,
  }),
);

/**
 * The push of the state seen from a View, the session's push otherwise.
 */
const pushFrom = Effect.fnUntraced(function* (view: string) {
  const session = yield* sessionQuotes;
  const push = yield* Effect.orDie(decodePush(session.statePush));

  return wholePush(
    Struct.assign(push.State, {
      View: view,
    }),
  );
});

/**
 * A stand-in stage that pushes the state seen from a View first.
 */
const standInFrom = (view: string) => {
  return Effect.flatMap(pushFrom(view), stageStandIn);
};

/**
 * Publishes the state seen from a View through a stand-in's `publish`.
 */
const publishFrom = <Failure>(publish: (push: Schema.Json) => Effect.Effect<void, Failure>, view: string) => {
  return Effect.flatMap(pushFrom(view), publish);
};

/**
 * The views of the states a run read, in order.
 */
const viewsOf = (states: readonly StageState[]) => {
  return Array.map(states, Struct.get('view'));
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('The stage’s state changes on a connection', (it) => {
  it.effect('gives a reader held back the newest state next, not the states it missed', () => {
    return Effect.gen(function* () {
      const standIn = yield* standInFrom('Crane');
      const services = yield* webSocketServicesTo(standIn.port);
      const first = yield* Deferred.make<void>();
      const gate = yield* Deferred.make<void>();

      const heldBack = yield* stateChanges.pipe(
        Stream.tap(() => {
          return Deferred.succeed(first, undefined).pipe(Effect.andThen(Deferred.await(gate)));
        }),
        Stream.take(2),
        Stream.runCollect,
        Effect.provideContext(services),
        Effect.forkChild,
      );

      yield* Deferred.await(first);

      const keepingUp = yield* stateChanges.pipe(
        Stream.takeUntil((state) => {
          return state.view === 'booth';
        }),
        Stream.runDrain,
        Effect.provideContext(services),
        Effect.forkChild,
      );

      yield* publishFrom(standIn.publish, 'Hall');
      yield* publishFrom(standIn.publish, 'Booth');
      yield* Fiber.join(keepingUp).pipe(Effect.timeout(SETTLING));
      yield* Deferred.succeed(gate, undefined);

      const states = yield* Fiber.join(heldBack).pipe(Effect.timeout(SETTLING));

      assert.deepStrictEqual(viewsOf(states), ['crane', 'booth']);
    });
  });

  it.effect('fails with RemoteControlUnreachable where it starts after its connection’s layer was released', () => {
    return Effect.gen(function* () {
      const standIn = yield* standInFrom('Crane');
      const connectionScope = yield* Scope.make();
      const services = yield* webSocketServicesTo(standIn.port).pipe(Scope.provide(connectionScope));

      yield* Scope.close(connectionScope, Exit.void);

      const exit = yield* stateChanges.pipe(Stream.runCollect, Effect.provideContext(services), Effect.exit, Effect.timeout(SETTLING));
      const failure = yield* Effect.flip(exit);

      deepStrictEqual(
        failure,
        RemoteControlUnreachable.make({
          message: `Remote Control at 127.0.0.1:${standIn.port} is no longer connected: the connection was released. Is the stage running (npm run unreal:game)?`,
        }),
      );
    });
  });

  it.effect('follows each connection’s own stage where the connections are built in one memo map', () => {
    return Effect.gen(function* () {
      const crane = yield* standInFrom('Crane');
      const hall = yield* standInFrom('Hall');
      const memoMap = yield* Layer.makeMemoMap;
      const craneServices = yield* webSocketServicesIn(crane.port, memoMap);
      const hallServices = yield* webSocketServicesIn(hall.port, memoMap);

      const craneStates = yield* stateChanges.pipe(Stream.take(1), Stream.runCollect, Effect.provideContext(craneServices), Effect.timeout(SETTLING));
      const hallStates = yield* stateChanges.pipe(Stream.take(1), Stream.runCollect, Effect.provideContext(hallServices), Effect.timeout(SETTLING));

      assert.deepStrictEqual([...viewsOf(craneStates), ...viewsOf(hallStates)], ['crane', 'hall']);
    });
  });

  it.effect('subscribes again for a reader that comes after the last one left, and starts it on the fresh state, not the one before', () => {
    return Effect.gen(function* () {
      const standIn = yield* standInFrom('Crane');
      const services = yield* webSocketServicesTo(standIn.port);
      const before = yield* stateChanges.pipe(Stream.take(1), Stream.runCollect, Effect.provideContext(services));

      yield* standIn.unsubscribed;
      yield* publishFrom(standIn.publish, 'Hall');

      const after = yield* stateChanges.pipe(Stream.take(1), Stream.runCollect, Effect.provideContext(services), Effect.timeout(SETTLING));

      // The second unsubscribe is sent before the run ends, and read by the stand-in a moment later.
      const received = yield* standIn.received.pipe(
        Effect.filterOrFail((names) => {
          return names.length === 4;
        }),
        Effect.eventually,
        Effect.timeout(SETTLING),
      );

      assert.deepStrictEqual([...viewsOf(before), ...viewsOf(after)], ['crane', 'hall']);
      assert.deepStrictEqual(received, ['stage.subscribe', 'stage.unsubscribe', 'stage.subscribe', 'stage.unsubscribe']);
    });
  });
});
