import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { docsRouterConfig } from '#src/app/vite/react-router-site.ts';
import { DOCS_BASE_PATH } from '#src/app/vite/site-location.ts';
import { PROFILE } from '#tests/fixtures/projects/fixture/apps/docs/src/shared/model/profile.ts';

/**
 * The configuration for the fixture project, whose folder is below this package's tests.
 */
const configAt = (directory: string) => {
  return docsRouterConfig({
    directory,
    profile: PROFILE,
  });
};

layer(NodeServices.layer)('The React Router configuration of a docs app', (it) => {
  it.effect("reads the app, the root layout and the route table from the shell, whichever project's folder it is called from", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const config = configAt('/work/repo/projects/alpha/apps/docs');

      const root = yield* fileSystem.exists(path.join(config.appDirectory ?? '', 'root.tsx'));
      const routes = yield* fileSystem.exists(path.join(config.appDirectory ?? '', 'routes.ts'));

      assert.isTrue(root);
      assert.isTrue(routes);
    });
  });

  it('serves the project below the deployment base path and builds into its own folder, prerendered as a static site', () => {
    const config = configAt('/work/repo/projects/alpha/apps/docs');

    assert.strictEqual(config.basename, `${DOCS_BASE_PATH}alpha/`);
    assert.strictEqual(config.buildDirectory, '/work/repo/projects/alpha/apps/docs/dist');
    assert.isFalse(config.ssr);
  });
});
