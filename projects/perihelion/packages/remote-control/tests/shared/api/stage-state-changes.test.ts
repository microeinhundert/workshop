import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { missingAt } from '@microeinhundert/test-kit';
import { Array, Cause, type Context, Deferred, Duration, Effect, Exit, Fiber, Option, Result, Scope, Stream, String } from 'effect';

import { stateChanges } from '#src/shared/api/stage-state-changes.ts';
import type { StageStateFeed } from '#src/shared/api/stage-state-feed.ts';
import { RemoteAnswerUnreadable, RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';
import { SESSION_PALETTE, SESSION_SCREEN_PRESETS, SESSION_SCREENS, sessionQuotes } from '#tests/helpers/session-quotes.ts';
import { stageStandIn } from '#tests/helpers/stand-in-stage.ts';
import { webSocketServicesTo } from '#tests/helpers/stand-in-web-socket.ts';

/**
 * The push of the state after a `SetView` to the Hall, as the session's subscriber received one.
 */
const HALL_PUSH = {
  State: {
    Act: 1,
    bAreFlashesSoftened: false,
    bAreScreensHeldBack: false,
    Beat: 34.666666666666664,
    bIsFlashWarningGiven: true,
    bIsPlaying: false,
    ColorPresets: [],
    ControlSource: 'Playback',
    FixturesSource: 'Playback',
    FlashesHeldBack: 0,
    FlashForecast: 'Looking',
    LasersSource: 'Playback',
    MostFlashesASecond: 3,
    MostFlashesInFiveSeconds: 5,
    Pitch: 0,
    PixelLinesSource: 'Playback',
    Rate: 1,
    ScreenPresets: [],
    Screens: [],
    ScreensSource: 'Playback',
    Seconds: 16.25,
    ShowSource: 'Playback',
    StrobesSource: 'Playback',
    Tempo: 128,
    TrussesSource: 'Programmer',
    View: 'Hall',
    Yaw: 0,
    Zoom: 1.5,
  },
  Type: 'StageStateChanged',
};

/**
 * A message of Remote Control's own on the same connection, which is no push of the stage's state.
 */
const PRESET_EVENT = {
  MessageName: 'PresetFieldsChanged',
};

/**
 * How long a run may take to settle before the test calls it hung.
 */
const SETTLING = Duration.seconds(3);

/**
 * The views of the states a run read, in order.
 */
const viewsOf = Array.map(({ view }: { readonly view: string }) => {
  return view;
});

/**
 * Starts reading the state changes on the connection's services in a fiber of its own, and waits for the first state.
 */
const readingFrom = Effect.fnUntraced(function* (services: Context.Context<StageStateFeed>, count: number) {
  const first = yield* Deferred.make<void>();

  const reading = yield* stateChanges.pipe(
    Stream.tap(() => {
      return Deferred.succeed(first, undefined);
    }),
    Stream.take(count),
    Stream.runCollect,
    Effect.provideContext(services),
    Effect.forkChild,
  );

  yield* Deferred.await(first);

  return reading;
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('The stage’s state changes', (it) => {
  it.effect('subscribes when read, decodes each push as GetState’s answer, skips other messages and unsubscribes when done', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const standIn = yield* stageStandIn(session.statePush);
      const services = yield* webSocketServicesTo(standIn.port);
      const reading = yield* readingFrom(services, 2);

      yield* standIn.publish(PRESET_EVENT);
      yield* standIn.publish(HALL_PUSH);

      const states = yield* Fiber.join(reading);

      yield* standIn.unsubscribed;

      const received = yield* standIn.received;

      assert.deepStrictEqual(received, ['stage.subscribe', 'stage.unsubscribe']);
      assert.deepStrictEqual(states[0], {
        act: 2,
        areFlashesSoftened: false,
        areScreensHeldBack: false,
        beat: 66.66666666666667,
        colorPresets: SESSION_PALETTE,
        controlSource: 'playback',
        fixturesSource: 'playback',
        flashesHeldBack: 0,
        flashForecast: 'none-held-back',
        isFlashWarningGiven: true,
        isPlaying: false,
        lasersSource: 'playback',
        mostFlashesASecond: 3,
        mostFlashesInFiveSeconds: 5,
        pitch: 0,
        pixelLinesSource: 'playback',
        rate: 1,
        screenPresets: SESSION_SCREEN_PRESETS,
        screens: SESSION_SCREENS,
        screensSource: 'playback',
        seconds: 31.25,
        showSource: 'playback',
        strobesSource: 'playback',
        tempo: 128,
        trussesSource: 'playback',
        view: 'crane',
        yaw: 0,
        zoom: 1.5,
      });
      assert.deepStrictEqual(
        Array.map(states, ({ trussesSource, view }) => {
          return [view, trussesSource];
        }),
        [
          ['crane', 'playback'],
          ['hall', 'programmer'],
        ],
      );
    });
  });

  it.effect('fails with RemoteAnswerUnreadable where a push carries a state of another shape', () => {
    return Effect.gen(function* () {
      const standIn = yield* stageStandIn({
        State: {
          View: 'Balcony',
        },
        Type: 'StageStateChanged',
      });

      const services = yield* webSocketServicesTo(standIn.port);
      const failure = yield* stateChanges.pipe(Stream.runCollect, Effect.provideContext(services), Effect.flip);

      yield* standIn.unsubscribed;

      deepStrictEqual(
        failure,
        RemoteAnswerUnreadable.make({
          message: String.concat('The stage pushed a state the client cannot read: ', missingAt(['Act'])),
        }),
      );
    });
  });

  it.effect('fails with RemoteControlUnreachable once the stage closes the connection', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const standIn = yield* stageStandIn(session.statePush);
      const services = yield* webSocketServicesTo(standIn.port);
      const reading = yield* readingFrom(services, 2);

      yield* standIn.close;

      const failure = yield* Fiber.join(reading).pipe(Effect.flip, Effect.timeout(SETTLING));

      deepStrictEqual(
        failure,
        RemoteControlUnreachable.make({
          message: `Remote Control at 127.0.0.1:${standIn.port} closed the connection: SocketCloseError. Is the stage running (npm run unreal:game)?`,
        }),
      );
    });
  });

  it.effect('fails with RemoteControlUnreachable where it outlives its connection’s layer', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const standIn = yield* stageStandIn(session.statePush);
      const connectionScope = yield* Scope.make();
      const services = yield* webSocketServicesTo(standIn.port).pipe(Scope.provide(connectionScope));
      const reading = yield* readingFrom(services, 2);

      yield* Scope.close(connectionScope, Exit.void);

      const failure = yield* Fiber.join(reading).pipe(Effect.flip, Effect.timeout(SETTLING));

      deepStrictEqual(
        failure,
        RemoteControlUnreachable.make({
          message: `Remote Control at 127.0.0.1:${standIn.port} is no longer connected: the connection was released. Is the stage running (npm run unreal:game)?`,
        }),
      );
    });
  });

  it.effect('settles when interrupted after its connection closed, without waiting to unsubscribe: interrupted, or failed first by the connection it saw close or released', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const standIn = yield* stageStandIn(session.statePush);
      const connectionScope = yield* Scope.make();
      const services = yield* webSocketServicesTo(standIn.port).pipe(Scope.provide(connectionScope));
      const reading = yield* readingFrom(services, 2);

      yield* standIn.close;
      yield* Scope.close(connectionScope, Exit.void);

      const exit = yield* Fiber.interrupt(reading).pipe(Effect.andThen(Fiber.await(reading)), Effect.timeout(SETTLING));

      // Each ending is right, as the race between the interruption and the run's reading of its connection goes: none
      // where it was interrupted, otherwise its whole outcome (a success, a failure or a defect alike).
      const ending = Exit.match(exit, {
        onFailure: (cause) => {
          if (Cause.hasInterruptsOnly(cause)) {
            return Option.none();
          }

          return Option.some<unknown>(Cause.squash(cause));
        },
        onSuccess: (states) => {
          return Option.some<unknown>(states);
        },
      });

      const endings = [
        Option.none(),
        Option.some(
          RemoteControlUnreachable.make({
            message: `Remote Control at 127.0.0.1:${standIn.port} closed the connection: SocketCloseError. Is the stage running (npm run unreal:game)?`,
          }),
        ),
        Option.some(
          RemoteControlUnreachable.make({
            message: `Remote Control at 127.0.0.1:${standIn.port} is no longer connected: the connection was released. Is the stage running (npm run unreal:game)?`,
          }),
        ),
      ];

      const matched = Array.filter(endings, (expected) => {
        return Result.isSuccess(
          Result.try(() => {
            deepStrictEqual(ending, expected);
          }),
        );
      });

      assert.lengthOf(matched, 1, `ended as ${String.String(ending)}`);
    });
  });

  it.effect('shares one subscription among the runs on a connection, so one that ends leaves the others their pushes', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const standIn = yield* stageStandIn(session.statePush);
      const services = yield* webSocketServicesTo(standIn.port);
      const longer = yield* readingFrom(services, 2);
      const shorter = yield* stateChanges.pipe(Stream.take(1), Stream.runCollect, Effect.provideContext(services));
      const whileLongerReads = yield* standIn.received;

      yield* standIn.publish(HALL_PUSH);

      const states = yield* Fiber.join(longer).pipe(Effect.timeout(SETTLING));

      yield* standIn.unsubscribed;

      assert.deepStrictEqual(viewsOf(shorter), ['crane']);
      assert.deepStrictEqual(viewsOf(states), ['crane', 'hall']);
      assert.deepStrictEqual(whileLongerReads, ['stage.subscribe']);
    });
  });
});
