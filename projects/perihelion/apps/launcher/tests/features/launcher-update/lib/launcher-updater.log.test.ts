import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { printedBy, structuredLogs } from '@microeinhundert/test-kit';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Effect, Layer } from 'effect';
import { TestConsole } from 'effect/testing';

import { appLauncher, offeredLauncher, statesOfLook, statesTo, whileOpen } from '#tests/helpers/launcher-updates.ts';

// A test console per case, so each reads only what its own run
// logged; the clock is the real one, for the server's sake.
layer(Layer.mergeAll(INSTALL_PLATFORM, structuredLogs, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('The log of the update of the Launcher', (it) => {
  it.effect('says why a newer Launcher did not arrive', () => {
    return Effect.gen(function* () {
      const launcher = yield* appLauncher;
      const { logLines } = yield* printedBy(whileOpen(launcher, statesOfLook));

      deepStrictEqual(logLines, [
        {
          annotations: {
            failure: 'SourceUnreachable',
            reason: 'The source answered 404.',
          },
          message: 'launcher_update_failed',
        },
      ]);
    });
  });

  it.effect('says nothing of one that did', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;
      const { logLines } = yield* printedBy(whileOpen(launcher, statesTo('Ready')));

      deepStrictEqual(logLines, []);
    });
  });
});
