import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { siteHashes, writeSourceHashes } from '#src/shared/lib/source-hashes.ts';
import { SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';
import { builtSiteOf, checkBuiltSite, selectPagePaths } from '#tests/helpers/built-site.ts';

/**
 * Writes a file with its text, below a folder that is there.
 */
const writeText = Effect.fn('writeText')(function* (file: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.writeFileString(file, text);
});

/**
 * A folder holding a built site (`pages/index.html`) and the source folder it was built from (`content/page.mdx` with
 * the given text), with the record of the sources the build writes beside the pages.
 */
const builtFrom = Effect.fn('builtFrom')(function* (text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const built = path.join(folder, 'pages');
  const content = path.join(folder, 'content');

  yield* fileSystem.makeDirectory(built, {
    recursive: true,
  });
  yield* fileSystem.makeDirectory(content, {
    recursive: true,
  });
  yield* writeText(path.join(built, 'index.html'), '<html/>');
  yield* writeText(path.join(content, 'page.mdx'), text);
  const hashes = yield* siteHashes([content, path.join(folder, 'examples')]);

  yield* writeSourceHashes(path.join(folder, SOURCE_HASHES_FILE), hashes);

  return {
    built,
    content,
  };
});

layer(NodeServices.layer)('checkBuiltSite', (it) => {
  it.effect('fails with the command that builds the site when the built folder is missing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const failure = yield* Effect.flip(checkBuiltSite(path.join(folder, 'pages')));

      assert.strictEqual(failure._tag, 'SiteNotBuilt');
      assert.include(failure.message, 'npm run build');
      assert.include(failure.message, '...@microeinhundert/docs');
    });
  });

  it.effect('passes when the built folder is there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      yield* checkBuiltSite(folder);
    });
  });

  it.effect('fails with the command that rebuilds the site when a source changed since the build, naming the file', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { built, content } = yield* builtFrom('# Page');

      yield* writeText(path.join(content, 'page.mdx'), '# Page, edited');

      const failure = yield* Effect.flip(checkBuiltSite(built, [content]));

      assert.strictEqual(failure._tag, 'SiteNotBuilt');
      assert.include(failure.message, 'older than');
      assert.include(failure.message, 'content/page.mdx');
      assert.include(failure.message, 'npm run build');
    });
  });

  it.effect('fails when the build recorded nothing it was built from, as a build of before the record is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { built, content } = yield* builtFrom('# Page');

      yield* fileSystem.remove(path.join(path.dirname(built), SOURCE_HASHES_FILE));

      const failure = yield* Effect.flip(checkBuiltSite(built, [content]));

      assert.include(failure.message, 'records no hashes of the files it is built from');
      assert.include(failure.message, 'npm run build');
    });
  });

  it.effect('passes a build whose sources are newer by their times but not by their content, as a restored build beside a fresh checkout is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { built, content } = yield* builtFrom('# Page');

      yield* fileSystem.utimes(path.join(built, 'index.html'), 1000, 1000);
      yield* fileSystem.utimes(path.join(content, 'page.mdx'), 2000, 2000);

      yield* checkBuiltSite(built, [content, path.join(path.dirname(content), 'examples')]);
    });
  });

  it.effect('resolves the built site below the docs app it is given, and fails naming the build when that app has none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();

      const failure = yield* Effect.flip(builtSiteOf(app));

      assert.include(failure.message, path.join(app, 'dist', 'pages'));
      assert.include(failure.message, 'npm run build');

      yield* fileSystem.makeDirectory(path.join(app, 'dist', 'pages'), {
        recursive: true,
      });

      const site = yield* builtSiteOf(app);

      assert.strictEqual(site, path.join(app, 'dist', 'pages'));
    });
  });

  it.effect('keeps every page when no filter is set, and says so', () => {
    return Effect.gen(function* () {
      const selected = yield* selectPagePaths(['', 'docs/a', 'docs/b'], Option.none());

      assert.deepStrictEqual(selected, {
        complete: true,
        paths: ['', 'docs/a', 'docs/b'],
      });
    });
  });

  it.effect('keeps the pages whose path holds an entry of the comma-separated filter, and says the run is partial', () => {
    return Effect.gen(function* () {
      const selected = yield* selectPagePaths(['', 'docs/guides/a', 'docs/guides/b', 'docs/reference/c'], Option.some('guides/a, reference'));

      assert.deepStrictEqual(selected, {
        complete: false,
        paths: ['docs/guides/a', 'docs/reference/c'],
      });
    });
  });

  it.effect('fails naming the filter when it matches no page, so a typo cannot pass a run that checked nothing', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(selectPagePaths(['docs/a', 'docs/b'], Option.some('nope')));

      assert.strictEqual(failure._tag, 'PageFilterMatchesNothing');
      assert.include(failure.message, 'DOCS_PAGES=nope');
      assert.include(failure.message, '`docs/a`, `docs/b`');
    });
  });
});
