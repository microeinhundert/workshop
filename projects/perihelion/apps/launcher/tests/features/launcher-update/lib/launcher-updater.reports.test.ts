import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Effect } from 'effect';

import { appLauncher, offeredLauncher, statesOfLook, statesTo, whileOpen } from '#tests/helpers/launcher-updates.ts';
import { tracesIn, tracesOf } from '#tests/helpers/recorded-sentry.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('What the update of the Launcher reports', (it) => {
  it.effect('traces a newer Launcher that arrives, and the restart a person asks for', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;

      const sent = yield* tracesOf(
        whileOpen(launcher, (update) => {
          return Effect.andThen(statesTo('Ready')(update), update.restart);
        }),
      );

      deepStrictEqual(tracesIn(sent), ['launcher.update', 'launcher.restart']);
    });
  });

  it.effect('traces no look that does not reach the source', () => {
    return Effect.gen(function* () {
      const launcher = yield* appLauncher;
      const sent = yield* tracesOf(whileOpen(launcher, statesOfLook));

      deepStrictEqual(tracesIn(sent), []);
    });
  });
});
