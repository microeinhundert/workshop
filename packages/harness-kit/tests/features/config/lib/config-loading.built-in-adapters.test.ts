import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Path, pipe, type Schema, String } from 'effect';

import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { BuiltInAdapterSchema, ExternalAdapterSchema } from '#src/features/config/model/config-adapters.ts';

/**
 * The GitHub Issues tracker of `acme/app`, as a configuration chooses it.
 */
const GITHUB_TRACKER = {
  options: {
    repository: 'acme/app',
  },
  use: 'github',
};

/**
 * A central configuration that chooses the GitHub Issues tracker, extended by a repository configuration with the
 * given adapters; gives the repository configuration's path.
 */
const extendingBuiltIn = Effect.fn('extendingBuiltIn')(function* (adapters: Schema.Json) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'central/harness.config.json': {
      adapters: {
        tracker: GITHUB_TRACKER,
      },
      policies: [],
    },
    'repository/harness.config.json': {
      adapters,
      extend: '../central/harness.config.json',
      policies: [],
    },
  });

  return path.join(root, 'repository', 'harness.config.json');
});

layer(NodeServices.layer)('Config loading of built-in adapters', (it) => {
  it.effect('keeps a built-in adapter the repository chooses the same way, beside the executables it adds', () => {
    return Effect.gen(function* () {
      const config = yield* extendingBuiltIn({
        policy: {
          executable: '/opt/guard',
        },
        tracker: GITHUB_TRACKER,
      });

      const loaded = yield* loadConfig([], config);

      assert.deepStrictEqual(loaded.adapters, [
        BuiltInAdapterSchema.make({
          name: 'tracker',
          options: GITHUB_TRACKER.options,
          use: 'github',
        }),
        ExternalAdapterSchema.make({
          executable: '/opt/guard',
          name: 'policy',
          timeout: Duration.seconds(10),
        }),
      ]);
    });
  });

  it.effect('refuses a repository configuration that swaps an extended built-in adapter for another or for an executable', () => {
    return Effect.gen(function* () {
      const other = yield* extendingBuiltIn({
        tracker: {
          options: {
            repository: 'acme/other',
          },
          use: 'github',
        },
      });

      const executable = yield* extendingBuiltIn({
        tracker: {
          executable: './tracker',
        },
      });

      const failures = yield* Effect.all([Effect.flip(loadConfig([], other)), Effect.flip(loadConfig([], executable))], {
        concurrency: 1,
      });

      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return pipe(failure.message, String.includes('it changes the adapters tracker of the configuration it extends'));
        }),
        [true, true],
      );
    });
  });

  it.effect('refuses a built-in adapter under a name other than forge or tracker, and Jira options it cannot read', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': {
          adapters: {
            docs: GITHUB_TRACKER,
            tracker: {
              options: {
                site: 'not a site',
              },
              use: 'jira',
            },
          },
          policies: [],
        },
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(loadConfig([], path.join(root, 'harness.config.json')));

      assert.include(failure.message, 'the adapter docs uses github, but only the forge and the tracker may use one of the kit');
      assert.include(failure.message, 'the options of the jira tracker adapter do not decode');
    });
  });
});
