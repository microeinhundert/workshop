import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, Path } from 'effect';

import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

layer(NodeServices.layer)('Config loading of the package manager', (it) => {
  it.effect('takes the packageManager of the nearest configuration of the chain that sets it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'central/harness.config.json': {
          packageManager: 'pnpm',
          policies: [],
        },
        'inherits/harness.config.json': {
          extend: '../central/harness.config.json',
          policies: [],
        },
        'repository/harness.config.json': {
          extend: '../central/harness.config.json',
          packageManager: 'bun',
          policies: [],
        },
        'unset/harness.config.json': {
          policies: [],
        },
      });

      const managers = yield* Effect.forEach(
        ['repository', 'inherits', 'unset'],
        (folder) => {
          return loadConfig(STAND_IN_CONSTRUCTORS, path.join(root, folder, 'harness.config.json')).pipe(
            Effect.orDie,
            Effect.map((config) => {
              return config.packageManager;
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(managers, [Option.some('bun'), Option.some('pnpm'), Option.none()]);
    });
  });

  it.effect('refuses a packageManager the kit does not run under', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          packageManager: 'yarn',
          policies: [],
        },
      });

      const failure = yield* Effect.flip(loadConfig(STAND_IN_CONSTRUCTORS, path.join(root, 'harness.config.json')));

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'packageManager');
    });
  });
});
