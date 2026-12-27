import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { INSTALL_PLATFORM, statesToEnd, updatesToReady } from '@microeinhundert/updates/testing';
import { Effect } from 'effect';

import { freshLauncher, offer, offeredUpdate, opened } from '#tests/helpers/install-runs.ts';
import { packagedStage } from '#tests/helpers/packaged-stage.ts';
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
});
