import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { versionMentionsIn } from '#tests/helpers/version-mentions.ts';

/**
 * A repository in a temporary folder with a public package at 1.4.2 and the pages and examples of its docs app, one
 * of which installs another version.
 */
const repository = Effect.gen(function* () {
  const root = yield* temporaryDirectory();

  yield* writeFiles(root, {
    'package.json': '{"workspaces":["projects/*/apps/*","projects/*/packages/*"]}',
    'projects/widgets/apps/docs/content/install.mdx': 'npm install -D @acme/widgets@1.3.0',
    'projects/widgets/apps/docs/examples/package.json': '{"devDependencies":{"@acme/widgets": "^1.4.0"}}',
    'projects/widgets/apps/docs/package.json': '{"name":"@acme/widgets-docs","private":true}',
    'projects/widgets/packages/widgets/package.json': '{"name":"@acme/widgets","version":"1.4.2"}',
  });

  return root;
});

layer(NodeServices.layer)('versionMentionsIn', (it) => {
  it.effect('names, for each file, a version of the documented package other than the one its manifest has in this checkout', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repository;
      const app = path.join(root, 'projects', 'widgets', 'apps', 'docs');

      const problems = yield* versionMentionsIn(
        {
          description: 'Widgets for everyone',
          package: '@acme/widgets',
          title: 'Widgets',
        },
        [path.join(app, 'content'), path.join(app, 'examples')],
        app,
      );

      const page = path.join(app, 'content', 'install.mdx');

      assert.deepStrictEqual(problems, [`${page}: npm install -D @acme/widgets@1.3.0 installs @acme/widgets without naming the 1.4.2 the docs describe`, `${page}: @acme/widgets@1.3.0 names a version other than the 1.4.2 the docs describe`]);
    });
  });

  it.effect('finds nothing for a profile that names no package', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repository;
      const app = path.join(root, 'projects', 'widgets', 'apps', 'docs');

      const problems = yield* versionMentionsIn(
        {
          description: 'Widgets for everyone',
          title: 'Widgets',
        },
        [path.join(app, 'content')],
        app,
      );

      assert.deepStrictEqual(problems, []);
    });
  });
});
