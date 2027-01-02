import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { sessionQuotes } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Get state command', (it) => {
  it.effect('prints the state the stage answered as one line of JSON in the client’s words', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { printed } = yield* againstStage(['get-state'], 200, session.firstState);

      assert.deepStrictEqual(printed, [
        '{"act":0,"areFlashesSoftened":false,"areScreensHeldBack":false,"beat":10.942307518323263,"colorPresets":[{"color":{"blue":1,"green":0.4910208582878113,"red":0.06847816705703735},"name":"Key"},{"color":{"blue":1,"green":0.015996292233467102,"red":0.1441284716129303},"name":"Accent"}],"controlSource":"playback","fixturesSource":"playback","flashesHeldBack":0,"flashesLeftOut":0,"flashForecast":"none-held-back","headsWithoutImage":0,"isFlashWarningGiven":true,"isLookingOverScore":false,"isPlaying":true,"lasersSource":"playback","lengthSeconds":90,"mostFlashesASecond":3,"mostFlashesInFiveSeconds":11,"openingSecondsLeft":0,"phase":"show","pitch":0,"pixelLinesSource":"playback","rate":1,"screenDrawings":[],"screenPresets":[],"screens":[],"screensSource":"playback","seconds":5.129206649214029,"show":{"isLoading":false,"isNextReady":false},"showLengthSeconds":90,"showSeconds":5.129206649214029,"showSource":"playback","strobesSource":"playback","tempo":128,"track":{},"trussesSource":"playback","view":"floor","yaw":0,"zoom":1}',
      ]);
    });
  });
});
