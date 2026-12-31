import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path } from 'effect';

import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { monorepo, resolveIn, TARGET_REPOSITORY } from '#tests/helpers/target-repository.ts';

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
      const resolved = yield* targetWorkspaces(path.join(root, 'release.config.ts'), decoded, TARGET_REPOSITORY);

      assert.deepStrictEqual(
        Array.map(resolved, ({ workspace }) => {
          return [workspace.name, workspace.folder, workspace.manifest.version];
        }),
        [['@acme/widgets', '.', '0.3.0']],
      );
    });
  });
});
