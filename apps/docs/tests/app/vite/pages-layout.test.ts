import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { layOutForPages } from '#src/app/vite/pages-layout.ts';

/**
 * The files of a browser build as React Router writes them under the base path `/base/`, with a page left in
 * `pages/` by an earlier build.
 */
const BUILD_FILES: readonly (readonly [string, string])[] = [
  ['client/base/index.html', 'landing'],
  ['client/base/docs/index.html', 'guide'],
  ['client/assets/entry.js', 'script'],
  ['client/index.html', 'fallback'],
  ['pages/stale.html', 'stale'],
];

/**
 * Writes a file of the build below `build`, with the folders it lies in.
 */
const writeBuildFile = Effect.fn('writeBuildFile')(function* (build: string, [file, text]: readonly [string, string]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(path.join(build, file)), {
    recursive: true,
  });

  yield* fileSystem.writeFileString(path.join(build, file), text);
});

/**
 * The text of a file of `pages/` below `build`.
 */
const readPage = Effect.fn('readPage')(function* (build: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(build, 'pages', file));
});

layer(NodeServices.layer)('layOutForPages', (it) => {
  it.effect('puts the pages, their assets and the fallback page as 404.html at the top of a fresh dist/pages', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const build = yield* fileSystem.makeTempDirectoryScoped();

      yield* Effect.forEach(
        BUILD_FILES,
        (entry) => {
          return writeBuildFile(build, entry);
        },
        {
          concurrency: 1,
        },
      );

      yield* layOutForPages(build, '/base/');

      const pages = yield* Effect.forEach(
        ['index.html', 'docs/index.html', 'assets/entry.js', '404.html'],
        (file) => {
          return readPage(build, file);
        },
        {
          concurrency: 'unbounded',
        },
      );

      const staleKept = yield* fileSystem.exists(`${build}/pages/stale.html`);

      assert.deepStrictEqual(pages, ['landing', 'guide', 'script', 'fallback']);
      assert.isFalse(staleKept);
    });
  });
});
