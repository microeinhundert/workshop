import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, String } from 'effect';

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
 * The files React Router writes for the resource routes and a page's navigation: each prerendered file with the data
 * a navigation in the browser would load in its place, which no navigation loads, and the data of a page, which one
 * does.
 */
const RESOURCE_FILES: readonly (readonly [string, string])[] = [
  ['client/base/llms.txt', 'index'],
  ['client/base/llms.txt.data', 'index data'],
  ['client/base/api/search', 'search index'],
  ['client/base/api/search.data', 'search index data'],
  ['client/base/markdown/docs.md', 'markdown'],
  ['client/base/markdown/docs.md.data', 'markdown data'],
  ['client/base/docs.data', 'guide data'],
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

  it.effect("leaves out the data React Router writes beside a file it prerenders, and keeps a page's data", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const build = yield* fileSystem.makeTempDirectoryScoped();

      yield* Effect.forEach(
        [...BUILD_FILES, ...RESOURCE_FILES],
        (entry) => {
          return writeBuildFile(build, entry);
        },
        {
          concurrency: 1,
        },
      );

      yield* layOutForPages(build, '/base/');

      const files = yield* fileSystem.readDirectory(`${build}/pages`, {
        recursive: true,
      });

      assert.deepStrictEqual(Array.sort(files, String.Order), ['404.html', 'api', 'api/search', 'assets', 'assets/entry.js', 'docs', 'docs.data', 'docs/index.html', 'index.html', 'llms.txt', 'markdown', 'markdown/docs.md']);
    });
  });
});
