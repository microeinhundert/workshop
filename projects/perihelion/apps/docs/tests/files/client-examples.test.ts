import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { RemoteControl, type RemoteRequest, StageRemote } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect, FileSystem, Layer, Option, Ref, Schema } from 'effect';

import { aimAHead } from '#examples/client/aim-a-head.ts';
import { alternateTwoColours } from '#examples/client/alternate-two-colours.ts';
import { breatheAFan } from '#examples/client/breathe-a-fan.ts';
import { breatheAStar } from '#examples/client/breathe-a-star.ts';
import { chaseTwoColours } from '#examples/client/chase-two-colours.ts';
import { cutOutTheLamp } from '#examples/client/cut-out-the-lamp.ts';
import { drawTheLines } from '#examples/client/draw-the-lines.ts';
import { fadeToSmoke } from '#examples/client/fade-to-smoke.ts';
import { fillTheLamp } from '#examples/client/fill-the-lamp.ts';
import { fireTheFlames } from '#examples/client/fire-the-flames.ts';
import { flyABatten } from '#examples/client/fly-a-batten.ts';
import { followAPreset } from '#examples/client/follow-a-preset.ts';
import { followATrack } from '#examples/client/follow-a-track.ts';
import { hangAnAurora } from '#examples/client/hang-an-aurora.ts';
import { laserFan } from '#examples/client/laser-fan.ts';
import { layAGradient } from '#examples/client/lay-a-gradient.ts';
import { lightThePool } from '#examples/client/light-the-pool.ts';
import { openTwoWings } from '#examples/client/open-two-wings.ts';
import { readTheStage } from '#examples/client/read-the-stage.ts';
import { redRails } from '#examples/client/red-rails.ts';
import { ringTheCurtains } from '#examples/client/ring-the-curtains.ts';
import { runAFlashDownTheHall } from '#examples/client/run-a-flash-down-the-hall.ts';
import { runAlongTheRoof } from '#examples/client/run-along-the-roof.ts';
import { sendAWave } from '#examples/client/send-a-wave.ts';
import { showADrawing } from '#examples/client/show-a-drawing.ts';
import { showAPicture } from '#examples/client/show-a-picture.ts';
import { softenTheFlashes } from '#examples/client/soften-the-flashes.ts';
import { storeAColour } from '#examples/client/store-a-colour.ts';
import { storeADrawing } from '#examples/client/store-a-drawing.ts';
import { storeAPicture } from '#examples/client/store-a-picture.ts';
import { strikeTheHall } from '#examples/client/strike-the-hall.ts';
import { tearTheRings } from '#examples/client/tear-the-rings.ts';
import { twistTheStars } from '#examples/client/twist-the-stars.ts';

/**
 * Whether a request's body calls the function named.
 */
const callsFunction = (functionName: string) => {
  const isCall = Schema.is(
    Schema.Struct({
      functionName: Schema.Literal(functionName),
    }),
  );

  return ({ body }: RemoteRequest) => {
    return Option.exists(body, isCall);
  };
};

/**
 * Whether a request asks for the version of the stage's API, which the client does before its first command.
 */
const asksVersion = callsFunction('GetApi');

/**
 * Whether a request asks for the stage's state.
 */
const asksState = callsFunction('GetState');

/**
 * What a stage answered to a request: its version, its state, the moment, or, to a command, that it plays it as asked,
 * which the client reads of the commands that program lights.
 */
const recordedAnswerTo = Effect.map(sessionQuotes, ({ api, firstState, readSeconds }) => {
  return (request: RemoteRequest) => {
    if (asksVersion(request)) {
      return api;
    }

    if (asksState(request)) {
      return firstState;
    }

    if (request.route !== '/remote/object/property') {
      return {
        ReturnValue: {
          FlashForecast: 'NoneHeldBack',
        },
      };
    }

    return readSeconds;
  };
});

/**
 * The bodies an example of the client sends to a stage that answers as the recorded one did, the question for the
 * version left out.
 */
const bodiesSentBy = Effect.fnUntraced(function* <Value, Failure>(example: Effect.Effect<Value, Failure, StageRemote>) {
  const requests = yield* Ref.make<readonly RemoteRequest[]>([]);
  const answerTo = yield* recordedAnswerTo;

  const remoteControl = Layer.succeed(
    RemoteControl,
    RemoteControl.of({
      send: (request) => {
        return Ref.update(requests, Array.append(request)).pipe(
          Effect.as({
            body: Option.some(answerTo(request)),
            status: 200,
          }),
        );
      },
    }),
  );

  yield* example.pipe(provideBuilt(StageRemote.layerNoDeps.pipe(Layer.provide(remoteControl))));

  const sent = yield* Ref.get(requests);

  return Array.flatMap(sent, (request) => {
    if (asksVersion(request)) {
      return [];
    }

    return Option.toArray(request.body);
  });
});

/**
 * The request a JSON example holds.
 */
const requestOf = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(`examples/${file}`);

  return yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Json))(text);
});

/**
 * Every example of the client that has a JSON tab beside it, with that request.
 */
const TABS = [
  {
    example: Effect.asVoid(aimAHead),
    file: 'requests/set-fixtures.json',
  },
  {
    example: Effect.asVoid(redRails),
    file: 'lights/red-rails.json',
  },
  {
    example: Effect.asVoid(storeAColour),
    file: 'requests/set-color-presets.json',
  },
  {
    example: Effect.asVoid(followAPreset),
    file: 'lights/follow-a-preset.json',
  },
  {
    example: Effect.asVoid(alternateTwoColours),
    file: 'lights/alternate-two-colours.json',
  },
  {
    example: Effect.asVoid(breatheAFan),
    file: 'lights/breathe-a-fan.json',
  },
  {
    example: Effect.asVoid(chaseTwoColours),
    file: 'lights/chase-two-colours.json',
  },
  {
    example: Effect.asVoid(layAGradient),
    file: 'lights/lay-a-gradient.json',
  },
  {
    example: Effect.asVoid(openTwoWings),
    file: 'lights/open-two-wings.json',
  },
  {
    example: Effect.asVoid(sendAWave),
    file: 'lights/send-a-wave.json',
  },
  {
    example: laserFan,
    file: 'lights/laser-fan.json',
  },
  {
    example: Effect.asVoid(fireTheFlames),
    file: 'lights/fire-the-flames.json',
  },
  {
    example: Effect.asVoid(followATrack(32.5, 124)),
    file: 'lights/follow-a-track.json',
  },
  {
    example: flyABatten,
    file: 'lights/fly-a-batten.json',
  },
  {
    example: Effect.asVoid(strikeTheHall),
    file: 'lights/strike-the-hall.json',
  },
  {
    example: Effect.asVoid(runAlongTheRoof),
    file: 'lights/run-along-the-roof.json',
  },
  {
    example: Effect.asVoid(hangAnAurora),
    file: 'requests/set-screens.json',
  },
  {
    example: Effect.asVoid(ringTheCurtains),
    file: 'visuals/ring-the-curtains.json',
  },
  {
    example: Effect.asVoid(twistTheStars),
    file: 'visuals/twist-the-stars.json',
  },
  {
    example: Effect.asVoid(tearTheRings),
    file: 'visuals/tear-the-rings.json',
  },
  {
    example: Effect.asVoid(storeAPicture),
    file: 'requests/set-screen-presets.json',
  },
  {
    example: Effect.asVoid(showAPicture),
    file: 'visuals/show-a-picture.json',
  },
  {
    example: Effect.asVoid(runAFlashDownTheHall),
    file: 'visuals/run-a-flash-down-the-hall.json',
  },
  {
    example: Effect.asVoid(fadeToSmoke),
    file: 'visuals/fade-to-smoke.json',
  },
  {
    example: Effect.asVoid(breatheAStar),
    file: 'visuals/breathe-a-star.json',
  },
  {
    example: Effect.asVoid(storeADrawing),
    file: 'requests/set-screen-drawings.json',
  },
  {
    example: Effect.asVoid(showADrawing),
    file: 'visuals/show-a-drawing.json',
  },
  {
    example: Effect.asVoid(drawTheLines),
    file: 'visuals/draw-the-lines.json',
  },
  {
    example: Effect.asVoid(lightThePool),
    file: 'visuals/light-the-pool.json',
  },
  {
    example: Effect.asVoid(fillTheLamp),
    file: 'visuals/fill-the-lamp.json',
  },
  {
    example: Effect.asVoid(cutOutTheLamp),
    file: 'visuals/cut-out-the-lamp.json',
  },
  {
    example: softenTheFlashes,
    file: 'lights/soften-the-flashes.json',
  },
  {
    example: Effect.asVoid(readTheStage),
    file: 'requests/get-state.json',
  },
  {
    example: StageRemote.use((stageRemote) => {
      return Effect.asVoid(stageRemote.readProperty('Seconds'));
    }),
    file: 'requests/read-seconds.json',
  },
];

layer(NodeServices.layer)('The client’s examples', (it) => {
  it.effect.each(TABS)('send the request of $file, which the page shows beside them', ({ example, file }) => {
    return Effect.gen(function* () {
      const bodies = yield* bodiesSentBy(example);
      const request = yield* requestOf(file);

      assert.deepStrictEqual(bodies, [request]);
    });
  });
});
