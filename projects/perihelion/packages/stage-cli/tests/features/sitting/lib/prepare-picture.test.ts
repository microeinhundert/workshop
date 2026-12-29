import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { RemoteControl, type RemoteRequest, STAGE_API_VERSION, StageRemote } from '@microeinhundert/perihelion-remote-control';
import { forkUntilSleeping, temporaryDirectory, untilSleeping } from '@microeinhundert/test-kit';
import { Array, Clock, Duration, Effect, Fiber, FileSystem, Inspectable, Layer, Option, Ref, String, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

import { preparePicture } from '#src/features/sitting/lib/prepare-picture.ts';
import type { SittingPicture } from '#src/features/sitting/model/sitting.ts';
import { begunLine } from '#tests/helpers/sitting-runs.ts';

/**
 * A picture of the sparks at 12.5 s, which the Show plays into from 2.5 s.
 */
const SPARKS: SittingPicture = {
  frames: 60,
  name: 'sparks',
  requests: [],
  scene: Option.some({
    playedFrom: Option.some(2.5),
    seconds: 12.5,
    view: 'floor',
    zoom: 1,
  }),
  taken: {},
};

/**
 * What a stage answers whose Show stands at 12.53 s.
 */
const ANSWER = {
  body: Option.some({
    ReturnValue: {
      Version: STAGE_API_VERSION,
      WebSocketMessages: [],
    },
    Seconds: 12.53,
  }),
  status: 200,
};

/**
 * The client of a stage that takes everything and notes each request with the milliseconds it came at.
 */
const notingStage = (noted: Ref.Ref<readonly (readonly [number, string])[]>) => {
  const remoteControl = Layer.succeed(
    RemoteControl,
    RemoteControl.of({
      send: Effect.fnUntraced(function* ({ body }: RemoteRequest) {
        const at = yield* Clock.currentTimeMillis;

        yield* Ref.update(noted, Array.append(Tuple.make(at, Inspectable.toStringUnknown(body))));

        return ANSWER;
      }),
    }),
  );

  return StageRemote.layerNoDeps.pipe(Layer.provideMerge(remoteControl));
};

layer(NodeServices.layer)('Preparing a picture', (it) => {
  it.effect('plays the Show so that it reaches the second as the picture begins, and answers the one it stood at', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const folder = yield* temporaryDirectory({
        'run.log': begunLine(0, 0),
      });

      const log = `${folder}/run.log`;
      const noted = yield* Ref.make<readonly (readonly [number, string])[]>([]);

      const turn = {
        index: 1,
        log,
      };

      const preparing = yield* forkUntilSleeping(preparePicture(turn, SPARKS).pipe(provideBuilt(notingStage(noted))), Duration.seconds(50));

      yield* TestClock.adjust(Duration.seconds(50));
      yield* untilSleeping(preparing, Duration.millis(250));
      yield* fileSystem.writeFileString(log, String.concat(begunLine(0, 0), begunLine(59, 1)));
      yield* TestClock.adjust(Duration.millis(250));

      const ready = yield* Fiber.join(preparing);
      const requests = yield* Ref.get(noted);

      const playedAt = Array.findFirst(requests, ([, body]) => {
        return String.includes(body, '"bIsPlaying": true');
      });

      assertSome(ready.stoodAt, 12.53);
      deepStrictEqual(Option.map(playedAt, Tuple.get(0)), Option.some(50_000));
    });
  });

  it.effect('fails rather than let the Show fall short where the moment to play it from has passed', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'run.log': begunLine(0, 0),
      });

      const noted = yield* Ref.make<readonly (readonly [number, string])[]>([]);

      const turn = {
        index: 1,
        log: `${folder}/run.log`,
      };

      yield* TestClock.adjust(Duration.seconds(51));

      const failure = yield* preparePicture(turn, SPARKS).pipe(provideBuilt(notingStage(noted)), Effect.flip);

      assert.strictEqual(failure._tag, 'SittingLate');
    });
  });
});
