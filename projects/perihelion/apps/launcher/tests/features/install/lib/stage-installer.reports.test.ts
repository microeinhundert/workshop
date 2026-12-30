import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { packagedStage } from '@microeinhundert/perihelion-launcher-cli/testing';
import { INSTALL_PLATFORM, statesToEnd, updatesToReady, updatesToRest } from '@microeinhundert/updates/testing';
import { Effect, MutableRef } from 'effect';

import { freshLauncher, offer, offeredUpdate, opened } from '#tests/helpers/install-runs.ts';
import { tracesIn, tracesOf } from '#tests/helpers/recorded-sentry.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('What the installation of the Stage reports', (it) => {
  it.effect('traces the first Stage as an installation', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      const sent = yield* tracesOf(opened(launcher, statesToEnd));

      deepStrictEqual(tracesIn(sent), ['stage.install']);
    });
  });

  it.effect('traces a newer Stage that arrives as an update', () => {
    return Effect.gen(function* () {
      const { launcher } = yield* offeredUpdate;
      const sent = yield* tracesOf(opened(launcher, updatesToReady));

      deepStrictEqual(tracesIn(sent), ['stage.update']);
    });
  });

  it.effect('traces no look that does not reach the source', () => {
    return Effect.gen(function* () {
      const { launcher } = yield* offeredUpdate;

      MutableRef.set(launcher.server.files, {});
      const sent = yield* tracesOf(opened(launcher, updatesToRest));

      deepStrictEqual(tracesIn(sent), []);
    });
  });

  it.effect('traces no look that finds nothing newer', () => {
    return Effect.gen(function* () {
      const { launcher, stage } = yield* offeredUpdate;

      yield* offer(launcher, stage);
      const sent = yield* tracesOf(opened(launcher, updatesToRest));

      deepStrictEqual(tracesIn(sent), []);
    });
  });
});
