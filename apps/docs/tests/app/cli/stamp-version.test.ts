import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { stampVersion } from '#src/app/cli/stamp-version.ts';

layer(NodeServices.layer)('stampVersion', (it) => {
  it.effect("writes the version the package's manifest has into each install command of its docs and README, and leaves every other file", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();

      yield* writeFiles(root, {
        'package.json': '{"workspaces":["projects/*/apps/*","projects/*/packages/*"]}',
        'projects/widgets/apps/docs/content/install.mdx': '```npm\nnpm install --save-dev @acme/widgets@1.3.0\n```\n',
        'projects/widgets/apps/docs/content/usage.mdx': 'Run `npx widgets check`.\n',
        'projects/widgets/apps/docs/package.json': '{"name":"@acme/widgets-docs","private":true}',
        'projects/widgets/packages/widgets/package.json': '{"name":"@acme/widgets","version":"1.4.2"}',
        'projects/widgets/packages/widgets/README.md': 'npm install --save-dev @acme/widgets\n',
      });

      const app = path.join(root, 'projects', 'widgets', 'apps', 'docs');
      const readme = path.join(root, 'projects', 'widgets', 'packages', 'widgets', 'README.md');

      const { changed } = yield* stampVersion(root, {
        name: '@acme/widgets',
        paths: [path.join(app, 'content'), readme],
      });

      const page = yield* fileSystem.readFileString(path.join(app, 'content', 'install.mdx'));
      const stampedReadme = yield* fileSystem.readFileString(readme);

      assert.deepStrictEqual(changed, [path.join(app, 'content', 'install.mdx'), readme]);
      assert.strictEqual(page, '```npm\nnpm install --save-dev @acme/widgets@1.4.2\n```\n');
      assert.strictEqual(stampedReadme, 'npm install --save-dev @acme/widgets@1.4.2\n');
    });
  });
});
