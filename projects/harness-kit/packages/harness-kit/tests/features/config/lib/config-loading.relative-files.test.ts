import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Path, type Schema } from 'effect';

import { configPolicies } from '#src/features/config/lib/config-loading.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';

/**
 * A toolchain entry that pins node to the given file.
 */
const toolchainEntry = (file: string): Schema.Json => {
  return {
    id: 'toolchain',
    options: {
      pins: [
        {
          expectFromFile: file,
          match: 'major',
          name: 'node',
          versionCommand: ['node', '-v'],
        },
      ],
    },
    use: 'toolchain',
  };
};

/**
 * An allowed-paths entry whose globs are in the given file.
 */
const allowedEntry = (file: string): Schema.Json => {
  return {
    id: 'deploy-paths',
    options: {
      allowOnly: {
        file,
      },
    },
    use: 'allowed-paths',
  };
};

/**
 * The path of a repository configuration that extends a central one in another folder, both holding the given entry.
 */
const repeatingConfig = Effect.fn('repeatingConfig')(function* (entry: Schema.Json) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'central/harness.config.json': {
      policies: [entry],
    },
    'repository/harness.config.json': {
      extend: '../central/harness.config.json',
      policies: [entry],
    },
  });

  return path.join(root, 'repository', 'harness.config.json');
});

/**
 * The failure of loading a repository configuration whose entry repeats the central entry.
 */
const repeatedFailure = Effect.fn('repeatedFailure')(function* (entry: Schema.Json) {
  const configFile = yield* repeatingConfig(entry);

  return yield* configPolicies(BUILT_IN_CONSTRUCTORS, configFile).pipe(Effect.flip);
});

layer(NodeServices.layer)('Config loading of a local entry that repeats a central ./ path', (it) => {
  it.effect('refuses a toolchain pin whose ./ file would resolve against the local folder', () => {
    return Effect.gen(function* () {
      const failure = yield* repeatedFailure(toolchainEntry('./node-version'));

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy toolchain reads ./node-version from its own folder');
    });
  });

  it.effect('refuses an allowed-paths file whose ../ path would resolve against the local folder', () => {
    return Effect.gen(function* () {
      const failure = yield* repeatedFailure(allowedEntry('../lists/deploy-paths.txt'));

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'Policy deploy-paths reads ../lists/deploy-paths.txt from its own folder');
    });
  });

  it.effect('loads a repeated entry whose paths are not relative to a configuration', () => {
    return Effect.gen(function* () {
      const configFile = yield* repeatingConfig(toolchainEntry('.nvmrc'));
      const policies = yield* configPolicies(BUILT_IN_CONSTRUCTORS, configFile).pipe(Effect.orDie);

      assert.isTrue(
        Array.some(policies, (policy) => {
          return policy.id === 'toolchain';
        }),
      );
    });
  });
});
