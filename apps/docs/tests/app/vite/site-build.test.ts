import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { SiteBuildFailed } from '#src/app/vite/site-build-failures.ts';
import { buildSiteIfStale } from '#src/app/vite/site-build.ts';
import { APP, builtRepository } from '#tests/helpers/built-repository.ts';

/**
 * Whether the app's `build` script ran.
 */
const wasRebuilt = Effect.fnUntraced(function* (app: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(app, 'rebuilt.txt'));
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('The pretest step of a docs app', (it) => {
  it.effect('leaves a site built from the current sources alone and prints nothing', () => {
    return Effect.gen(function* () {
      const { app } = yield* builtRepository();

      yield* buildSiteIfStale(app);

      const rebuilt = yield* wasRebuilt(app);
      const lines = yield* TestConsole.logLines;

      assert.isFalse(rebuilt);
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect.each([
    {
      change: 'a page was edited',
      file: `${APP}/content/page.mdx`,
      text: '# Edited',
    },
    {
      change: "the project's glossary, whose terms the pages link, was edited",
      file: 'projects/atlas/GLOSSARY.md',
      text: '# Atlas',
    },
    {
      change: 'the page generator writes another page than the build read',
      file: `${APP}/src/app/generate-pages.ts`,
      text: "import { writeFileSync } from 'node:fs';\nwriteFileSync('content/reference.mdx', '# Reference');\n",
    },
  ])('builds the site when $change since the build, and says why', ({ file, text }) => {
    return Effect.gen(function* () {
      const { app, root } = yield* builtRepository();

      yield* writeFiles(root, {
        [file]: text,
      });

      yield* buildSiteIfStale(app);

      const rebuilt = yield* wasRebuilt(app);
      const lines = yield* TestConsole.logLines;

      assert.isTrue(rebuilt);
      assert.lengthOf(lines, 1);
      assert.include(Array.join(Array.map(lines, String), '\n'), 'is older than the files it is built from');
    });
  });

  it.effect('builds a site that was built for another base path, and names both', () => {
    return Effect.gen(function* () {
      const { app } = yield* builtRepository();

      yield* buildSiteIfStale(app).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {
              DOCS_BASE_PATH: '/fixture-base/',
            },
          }),
        ),
      );

      const rebuilt = yield* wasRebuilt(app);
      const lines = yield* TestConsole.logLines;

      assert.isTrue(rebuilt);
      assert.include(Array.join(Array.map(lines, String), '\n'), 'is built for the base path `/` and not for `/fixture-base/`');
    });
  });

  it.effect('builds a site that is missing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { app } = yield* builtRepository();

      yield* fileSystem.remove(path.join(app, 'dist'), {
        recursive: true,
      });

      yield* buildSiteIfStale(app);

      const rebuilt = yield* wasRebuilt(app);

      assert.isTrue(rebuilt);
    });
  });

  it.effect('fails with SiteBuildFailed, naming the command and the exit code, when the build fails', () => {
    return Effect.gen(function* () {
      const { app, root } = yield* builtRepository();

      yield* writeFiles(root, {
        [`${APP}/content/page.mdx`]: '# Edited',
        [`${APP}/package.json`]: {
          name: 'atlas-docs',
          scripts: {
            build: 'exit 3',
          },
        },
      });

      const failure = yield* Effect.flip(buildSiteIfStale(app));

      assert.instanceOf(failure, SiteBuildFailed);
      assert.include(failure.message, '`npm run build`');
      assert.include(failure.message, 'exit code 3');
    });
  });
});
