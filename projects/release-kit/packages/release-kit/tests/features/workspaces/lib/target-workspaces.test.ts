import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path, type Schema } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * The repository the tests release from.
 */
const REPOSITORY = 'acme/widgets';

/**
 * A repository of two workspaces whose npm package names the given repository field.
 */
const monorepo = (repository: Schema.Json): FileTree => {
  return {
    'package.json': {
      name: 'root',
      private: true,
      workspaces: ['packages/*'],
    },
    'packages/docs/package.json': {
      name: '@acme/docs',
      private: true,
      version: '1.0.0',
    },
    'packages/widgets/package.json': {
      name: '@acme/widgets',
      repository,
      version: '1.2.0',
    },
    'packages/widgets/release.config.ts': '',
  };
};

/**
 * The workspaces of the given configuration's targets, in a repository
 * of the given files, its configuration in the widgets workspace.
 */
const resolveIn = Effect.fn('resolveIn')(function* (files: FileTree, config: ReleaseConfigInput) {
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);
  const decoded = yield* decodedConfig(config);

  return yield* targetWorkspaces(path.join(root, 'packages/widgets/release.config.ts'), decoded, REPOSITORY);
});

layer(NodeServices.layer)('Target workspaces', (it) => {
  it.effect('names a missing bundled workspace and the target that bundles it', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        resolveIn(monorepo('https://github.com/acme/widgets'), {
          ...VALID_CONFIG,
          targets: [
            {
              bundles: ['@acme/missing'],
              kind: 'npm',
              workspace: '@acme/widgets',
            },
          ],
        }),
      );

      assert.strictEqual(failure._tag, 'WorkspaceNotFound');
      assert.include(failure.message, '@acme/missing');
      assert.include(failure.message, '@acme/widgets');
    });
  });

  it.effect.each([
    {
      manifest: {},
      title: 'without scripts',
    },
    {
      manifest: {
        scripts: {
          build: 'tsc',
        },
      },
      title: 'without that script',
    },
  ])('refuses a release file built with a script the manifest does not have, in a manifest $title', ({ manifest }) => {
    return Effect.gen(function* () {
      const files: FileTree = {
        ...monorepo('https://github.com/acme/widgets'),
        'packages/widgets/package.json': {
          name: '@acme/widgets',
          version: '1.2.0',
          ...manifest,
        },
      };

      const failure = yield* Effect.flip(resolveIn(files, FILES_CONFIG));

      assert.strictEqual(failure._tag, 'BuildScriptMissing');
      assert.strictEqual(failure.message, 'The files target @acme/widgets builds release files with `npm run compile`, which its manifest does not have.');
      assert.strictEqual(failure.fix, 'Add the script to `scripts` in packages/widgets/package.json, or correct `buildScript` in the configuration.');
    });
  });

  it.effect('refuses a site built with a script the manifest does not have', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        resolveIn(monorepo('https://github.com/acme/widgets'), {
          ...VALID_CONFIG,
          targets: [
            {
              buildScript: 'pages',
              kind: 'pages',
              outputDirectory: 'dist',
              workspace: '@acme/docs',
            },
          ],
        }),
      );

      assert.strictEqual(failure._tag, 'BuildScriptMissing');
      assert.strictEqual(failure.message, 'The pages target @acme/docs builds its site with `npm run pages`, which its manifest does not have.');
      assert.strictEqual(failure.fix, 'Add the script to `scripts` in packages/docs/package.json, or correct `buildScript` in the configuration.');
    });
  });

  it.effect("finds each target's workspace by its package name, with its folder and version", () => {
    return Effect.gen(function* () {
      const resolved = yield* resolveIn(monorepo('https://github.com/acme/widgets'), {
        ...VALID_CONFIG,
        targets: [
          ...VALID_CONFIG.targets,
          {
            kind: 'pages',
            outputDirectory: 'dist',
            workspace: '@acme/docs',
          },
        ],
      });

      assert.deepStrictEqual(
        Array.map(resolved, ({ target, workspace }) => {
          return [target.kind, workspace.name, workspace.folder, workspace.manifest.version];
        }),
        [
          ['npm', '@acme/widgets', 'packages/widgets', '1.2.0'],
          ['pages', '@acme/docs', 'packages/docs', '1.0.0'],
        ],
      );
    });
  });

  it.effect.each([
    {
      form: 'an https URL',
      url: 'git+https://github.com/acme/widgets.git',
    },
    {
      form: 'an ssh URL',
      url: 'git@github.com:acme/widgets.git',
    },
    {
      form: 'a github: shorthand',
      url: 'github:acme/widgets',
    },
    {
      form: 'an owner/name shorthand',
      url: 'Acme/Widgets',
    },
  ])('accepts an npm manifest whose repository is $form', ({ url }) => {
    return Effect.gen(function* () {
      const resolved = yield* resolveIn(
        monorepo({
          type: 'git',
          url,
        }),
        VALID_CONFIG,
      );

      assert.lengthOf(resolved, 1);
    });
  });

  it.effect('refuses an npm target whose manifest names no repository, naming the field to set', () => {
    return Effect.gen(function* () {
      const failure = yield* resolveIn(
        {
          ...monorepo(null),
          'packages/widgets/package.json': {
            name: '@acme/widgets',
            version: '1.2.0',
          },
        },
        VALID_CONFIG,
      ).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'RepositoryUnnamed');
      assert.include(failure.message, 'The npm target @acme/widgets');
      assert.include(failure.message, 'names no `repository.url`');
      assert.include(failure.fix, '`repository.url` to `git+https://github.com/acme/widgets.git`');
      assert.include(failure.fix, 'packages/widgets/package.json');
    });
  });

  it.effect('refuses an npm target whose manifest names another repository, naming both', () => {
    return Effect.gen(function* () {
      const failure = yield* resolveIn(monorepo('https://github.com/acme/gadgets'), VALID_CONFIG).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'RepositoryMismatch');
      assert.include(failure.message, '`acme/gadgets`');
      assert.include(failure.message, '`acme/widgets`');
      assert.include(failure.fix, 'git+https://github.com/acme/widgets.git');
    });
  });

  it.effect('does not ask a pages target for a repository', () => {
    return Effect.gen(function* () {
      const resolved = yield* resolveIn(monorepo('https://github.com/acme/widgets'), {
        ...VALID_CONFIG,
        targets: [
          {
            kind: 'pages',
            outputDirectory: 'dist',
            workspace: '@acme/docs',
          },
        ],
      });

      assert.lengthOf(resolved, 1);
    });
  });

  it.effect('refuses a target whose workspace the repository does not have, naming the workspaces it has', () => {
    return Effect.gen(function* () {
      const failure = yield* resolveIn(monorepo('acme/widgets'), {
        ...VALID_CONFIG,
        targets: [
          {
            kind: 'npm',
            workspace: '@acme/gizmos',
          },
        ],
      }).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'WorkspaceNotFound');
      assert.include(failure.message, '`@acme/gizmos`');
      assert.include(failure.message, '@acme/docs, @acme/widgets');
    });
  });

  it.effect('reads a repository without workspaces as one workspace, the folder of the configuration', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'package.json': {
          name: '@acme/widgets',
          repository: 'acme/widgets',
          version: '0.3.0',
        },
      }).pipe(Effect.orDie);

      const decoded = yield* decodedConfig(VALID_CONFIG);
      const resolved = yield* targetWorkspaces(path.join(root, 'release.config.ts'), decoded, REPOSITORY);

      assert.deepStrictEqual(
        Array.map(resolved, ({ workspace }) => {
          return [workspace.name, workspace.folder, workspace.manifest.version];
        }),
        [['@acme/widgets', '.', '0.3.0']],
      );
    });
  });
});
