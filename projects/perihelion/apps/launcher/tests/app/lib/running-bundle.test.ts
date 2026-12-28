import { layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Effect, Path } from 'effect';

import { runningBundle } from '#src/app/lib/running-bundle.ts';

layer(Path.layer)('runningBundle', (it) => {
  it.effect('names the app a packaged Launcher runs from, whatever the person calls it', () => {
    return Effect.gen(function* () {
      const bundle = yield* runningBundle('/Users/ada/Apps/My Perihelion.app/Contents/MacOS/Perihelion', true);

      assertSome(bundle, '/Users/ada/Apps/My Perihelion.app');
    });
  });

  it.effect('names none for a Launcher that a developer starts, which runs in the app of Electron', () => {
    return Effect.gen(function* () {
      const bundle = yield* runningBundle('/work/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron', false);

      assertNone(bundle);
    });
  });
});
