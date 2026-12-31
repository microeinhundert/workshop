import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { FileTree } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { monorepo, resolveIn } from '#tests/helpers/target-repository.ts';

layer(NodeServices.layer)('The build scripts of target workspaces', (it) => {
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
      assert.strictEqual(failure.fix, 'Add the script to `scripts` in packages/widgets/package.json, or name the one that builds it as `buildScript` in the configuration.');
    });
  });

  it.effect.each([
    {
      build: {},
      script: 'build',
      title: 'the default script',
    },
    {
      build: {
        buildScript: 'pages',
      },
      script: 'pages',
      title: 'a script the target names',
    },
  ])('refuses a site built with $title where the manifest does not have it', ({ build, script }) => {
    return Effect.gen(function* () {
      const files: FileTree = {
        ...monorepo('https://github.com/acme/widgets'),
        'packages/docs/package.json': {
          name: '@acme/docs',
          private: true,
          version: '1.0.0',
        },
      };

      const failure = yield* Effect.flip(
        resolveIn(files, {
          ...VALID_CONFIG,
          targets: [
            {
              ...build,
              kind: 'pages',
              outputDirectory: 'dist',
              workspace: '@acme/docs',
            },
          ],
        }),
      );

      assert.strictEqual(failure._tag, 'BuildScriptMissing');
      assert.strictEqual(failure.message, `The pages target @acme/docs builds its site with \`npm run ${script}\`, which its manifest does not have.`);
      assert.strictEqual(failure.fix, 'Add the script to `scripts` in packages/docs/package.json, or name the one that builds it as `buildScript` in the configuration.');
    });
  });
});
