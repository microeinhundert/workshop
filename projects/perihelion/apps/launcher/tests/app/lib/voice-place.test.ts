import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { voicePlaceOf } from '#src/app/lib/voice-place.ts';

layer(NodeServices.layer)('voicePlaceOf', (it) => {
  it.effect('is the folder `voice` that is packed beside the build, and the program beside the main one', () => {
    return Effect.gen(function* () {
      const place = yield* voicePlaceOf('/Perihelion.app/Contents/Resources/app.asar/dist/server');

      assert.deepStrictEqual(place, {
        folder: '/Perihelion.app/Contents/Resources/app.asar/voice',
        program: '/Perihelion.app/Contents/Resources/app.asar/dist/server/voice-thread.js',
      });
    });
  });
});
