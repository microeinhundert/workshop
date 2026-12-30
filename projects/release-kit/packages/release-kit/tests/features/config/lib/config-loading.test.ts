import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CONFIG_LOAD_DEADLINE } from '@microeinhundert/kit-foundation';
import { forkUntilSleeping, HANGING_MODULE, moduleStarted, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber, Path, type Schema, String, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * Loads a `release.config.ts` that default-exports the given value, from a folder of its own.
 */
const loadWritten = Effect.fn('loadWritten')(function* (config: Schema.Json) {
  const path = yield* Path.Path;

  const text = yield* configModuleText(config).pipe(Effect.orDie);

  const root = yield* temporaryDirectory({
    'release.config.ts': text,
  }).pipe(Effect.orDie);

  return yield* loadReleaseConfig(path.join(root, 'release.config.ts'));
});

/**
 * The problem of a configuration that does not load, as its failure's message and fix name it.
 */
const failureOf = Effect.fn('failureOf')(function* (config: Schema.Json) {
  const failure = yield* loadWritten(config).pipe(Effect.flip);

  return {
    fix: failure.reason.fix,
    message: failure.reason.message,
    tag: failure.reason._tag,
  };
});

layer(NodeServices.layer)('Config loading', (it) => {
  it.effect('decodes the default export of a release.config.ts', () => {
    return Effect.gen(function* () {
      const loaded = yield* loadWritten(VALID_CONFIG);

      assert.deepStrictEqual(loaded.config, VALID_CONFIG);
      assert.isTrue(String.endsWith(loaded.file, '/release.config.ts'));
    });
  });

  it.effect.each([
    {
      build: {
        buildScript: 'build:site',
      },
      title: 'build script',
    },
    {
      build: {
        buildTask: 'build:site',
      },
      title: 'build task',
    },
  ])('decodes a pages target with its $title and output directory', ({ build }) => {
    return Effect.gen(function* () {
      const config: ReleaseConfigInput = {
        ...VALID_CONFIG,
        targets: [
          {
            ...build,
            includeDependents: true,
            kind: 'pages',
            lanes: ['prod'],
            outputDirectory: 'dist/client',
            workspace: '@acme/docs',
          },
        ],
      };

      const loaded = yield* loadWritten(config);

      assert.deepStrictEqual(loaded.config, config);
    });
  });

  it.effect('reports a path that does not exist as not found, naming the flag', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const file = path.join(root, 'release.config.ts');

      const failure = yield* loadReleaseConfig(file).pipe(Effect.flip);

      assert.deepStrictEqual(
        [failure._tag, failure.reason._tag, failure.reason.message, failure.reason.fix],
        ['ReleaseConfigBroken', 'ConfigNotFound', `The release configuration ${file} that \`--config\` names does not exist.`, `Create ${file}, or give \`--config\` the path of an existing release configuration.`],
      );
    });
  });

  it.effect('reports a module that throws as unloadable, naming the check to run', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'release.config.ts': "throw new Error('broken');\n",
      });

      const file = path.join(root, 'release.config.ts');

      const failure = yield* loadReleaseConfig(file).pipe(Effect.flip);

      assert.strictEqual(failure.reason._tag, 'ConfigUnloadable');
      assert.include(failure.reason.message, 'broken');
      assert.include(failure.reason.fix, '`release-kit plan --config <path>`');
    });
  });

  it.effect('reports a module that does not finish loading within the deadline as unloadable, naming the check to run', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'release.config.ts': HANGING_MODULE,
      });

      const file = path.join(root, 'release.config.ts');

      const fiber = yield* forkUntilSleeping(loadReleaseConfig(file), CONFIG_LOAD_DEADLINE);

      yield* moduleStarted(root);
      yield* TestClock.adjust(CONFIG_LOAD_DEADLINE);
      const failure = yield* fiber.pipe(Fiber.join, Effect.flip);

      assert.deepStrictEqual(
        [failure._tag, failure.reason._tag, failure.reason.message, failure.reason.fix],
        [
          'ReleaseConfigBroken',
          'ConfigUnloadable',
          `The release configuration ${file} could not be loaded: it did not load within 5s.`,
          `Make ${file} and the modules it imports load without throwing or waiting, then run \`release-kit plan --config <path>\` until it passes.`,
        ],
      );
    });
  });

  it.effect('reports a configuration that throws while it is read as unloadable, naming the error', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'release.config.ts': "export default new Proxy(\n  {},\n  {\n    ownKeys: () => {\n      throw new RangeError('no name today');\n    },\n  },\n);\n",
      });

      const file = path.join(root, 'release.config.ts');

      const failure = yield* loadReleaseConfig(file).pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, failure.reason._tag], ['ReleaseConfigBroken', 'ConfigUnloadable']);
      assert.include(failure.reason.message, 'could not be loaded: RangeError: no name today');
      assert.include(failure.reason.fix, 'load without throwing or waiting');
    });
  });

  it.effect('reports a module without a default export as unloadable', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'release.config.ts': 'export const name = 1;\n',
      });

      const failure = yield* loadReleaseConfig(path.join(root, 'release.config.ts')).pipe(Effect.flip);

      assert.strictEqual(failure.reason._tag, 'ConfigUnloadable');
      assert.include(failure.reason.message, 'it has no default export');
    });
  });

  it.effect('reports a configuration without a name as invalid, naming the field', () => {
    return Effect.gen(function* () {
      const { name: _name, ...nameless } = VALID_CONFIG;

      const failure = yield* failureOf(nameless);

      assert.strictEqual(failure.tag, 'ConfigInvalid');
      assert.include(failure.message, '["name"]');
      assert.include(failure.fix, 'Correct ');
    });
  });

  it.effect('reports a target of an unknown kind as invalid, naming the field', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf({
        ...VALID_CONFIG,
        targets: [
          {
            kind: 'zip',
            workspace: '@acme/widgets',
          },
        ],
      });

      assert.strictEqual(failure.tag, 'ConfigInvalid');
      assert.include(failure.message, '"kind": "npm"');
      assert.include(failure.message, '"kind": "pages"');
      assert.include(failure.message, 'at ["targets"][0]');
    });
  });

  it.effect('reports a misspelt key as invalid instead of ignoring it', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf({
        ...VALID_CONFIG,
        verfiy: {
          workflow: 'ci.yml',
        },
      });

      assert.strictEqual(failure.tag, 'ConfigInvalid');
      assert.include(failure.message, 'verfiy');
    });
  });

  it.effect('reports a tag template without {version} as invalid', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf({
        ...VALID_CONFIG,
        targets: [
          {
            kind: 'npm',
            tag: 'widgets',
            workspace: '@acme/widgets',
          },
        ],
      });

      assert.strictEqual(failure.tag, 'ConfigInvalid');
      assert.include(failure.message, '["tag"]');
    });
  });

  it.effect('reports a lane reference problem as invalid, naming the field and the fix', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf({
        ...VALID_CONFIG,
        targets: [
          {
            kind: 'npm',
            lanes: ['prod', 'beta'],
            workspace: '@acme/widgets',
          },
        ],
      });

      assert.deepStrictEqual(failure.tag, 'ConfigInvalid');
      assert.include(failure.message, '`targets[0].lanes` names `beta`, which `lanes` does not declare: declare it under `lanes` or remove it');
      assert.include(failure.fix, 'release-kit plan --config <path>');
    });
  });

  it.effect('loads a configuration whose files are released with an npm target of their workspace', () => {
    return Effect.gen(function* () {
      const { config } = yield* loadWritten({
        ...VALID_CONFIG,
        targets: [
          ...VALID_CONFIG.targets,
          {
            files: [
              {
                file: 'schema.json',
                name: 'schema.json',
              },
            ],
            kind: 'files',
            tag: 'widgets@{version}',
            workspace: '@acme/widgets',
          },
        ],
      });

      assert.deepStrictEqual(Array.map(config.targets, Struct.get('kind')), ['npm', 'files']);
    });
  });
});
