import { assert, layer } from '@effect/vitest';
import { Config, Effect } from 'effect';

import { ENSURE_BUILT_SERVICES, STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

layer(ENSURE_BUILT_SERVICES)('The services of the staged package', (it) => {
  it.effect('read the variables of the environment the suite runs in', () => {
    return Effect.gen(function* () {
      const path = yield* Config.String('PATH');

      assert.isAbove(path.length, 0);
    });
  });

  it.effect('switch the builds on, whatever the shell that runs the suite sets', () => {
    return Effect.gen(function* () {
      const leave = yield* Config.Boolean(STAGED_CONFIG.noBuildVariable);

      assert.isFalse(leave);
    });
  });
});
