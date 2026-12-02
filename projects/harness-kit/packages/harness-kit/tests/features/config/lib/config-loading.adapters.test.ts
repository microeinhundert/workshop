import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path, type Schema } from 'effect';

import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { ExternalAdapterSchema } from '#src/features/config/model/config-adapters.ts';

/**
 * A central configuration with a tracker adapter in its folder, extended by a repository configuration with the given
 * adapters; gives the folder and the repository configuration's path.
 */
const extendingAdapters = Effect.fn('extendingAdapters')(function* (adapters: Schema.Json) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'central/harness.config.json': {
      adapters: {
        tracker: {
          executable: './tracker',
        },
      },
      policies: [],
    },
    'repository/harness.config.json': {
      adapters,
      extend: '../central/harness.config.json',
      policies: [],
    },
  });

  return {
    config: path.join(root, 'repository', 'harness.config.json'),
    root,
  };
});

layer(NodeServices.layer)('Config loading of adapters', (it) => {
  it.effect('resolves an adapter named from the folder of the configuration that names it, with the default timeout', () => {
    return Effect.gen(function* () {
      const { config, root } = yield* extendingAdapters({
        forge: {
          executable: 'forge-adapter',
          timeoutMillis: 2000,
        },
      });

      const loaded = yield* loadConfig([], config);

      assert.deepStrictEqual(loaded.adapters, [
        ExternalAdapterSchema.make({
          executable: `${root}/central/tracker`,
          name: 'tracker',
          timeout: Duration.seconds(10),
        }),
        ExternalAdapterSchema.make({
          executable: 'forge-adapter',
          name: 'forge',
          timeout: Duration.seconds(2),
        }),
      ]);
    });
  });

  it.effect('keeps an extended adapter the repository names the same way', () => {
    return Effect.gen(function* () {
      const { config } = yield* extendingAdapters({
        tracker: {
          executable: '../central/tracker',
        },
      });

      const loaded = yield* loadConfig([], config);

      assert.lengthOf(loaded.adapters, 1);
    });
  });

  it.effect('refuses a repository configuration that changes an adapter of the configuration it extends', () => {
    return Effect.gen(function* () {
      const { config } = yield* extendingAdapters({
        tracker: {
          executable: './my-tracker',
        },
      });

      const failure = yield* Effect.flip(loadConfig([], config));

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'it changes the adapters tracker of the configuration it extends');
    });
  });
});
