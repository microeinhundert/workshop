import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path } from 'effect';

import { buildSiteIfStale } from '#src/app/vite/site-build.ts';
import { APP, builtRepository } from '#tests/helpers/built-repository.ts';

/**
 * How long the case gets: it starts npm and Node.js several times, which takes seconds on a loaded machine.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

// A live clock, since the build is a real process and the run that waits for it looks again by the clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The pretest steps of a docs app that start at once', (it) => {
  it.effect(
    'build a missing site once, and leave no lock',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const { app, root } = yield* builtRepository();

        yield* writeFiles(root, {
          [`${APP}/package.json`]: {
            name: 'atlas-docs',
            scripts: {
              build: 'echo built >> builds.txt; sleep 1; mkdir -p dist/pages; echo page > dist/pages/index.html',
            },
          },
        });

        yield* fileSystem.remove(path.join(app, 'dist', 'pages'), {
          recursive: true,
        });

        yield* Effect.all([buildSiteIfStale(app), buildSiteIfStale(app)], {
          concurrency: 'unbounded',
        });

        const builds = yield* fileSystem.readFileString(path.join(app, 'builds.txt'));
        const siblings = yield* fileSystem.readDirectory(app);

        assert.strictEqual(builds, 'built\n');
        assert.notInclude(siblings, 'dist.lock');
      });
    },
    CASE_TIMEOUT,
  );
});
