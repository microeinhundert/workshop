import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { builtSiteOf, checkBuiltSite } from '#tests/helpers/built-site.ts';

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

  it.effect('fails with the command that rebuilds the site when a source is newer than the build', () => {
    return Effect.gen(function* () {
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
      yield* fileSystem.writeFileString(path.join(built, 'index.html'), '<html/>');
      yield* fileSystem.writeFileString(path.join(content, 'page.mdx'), '# Page');
      yield* fileSystem.utimes(path.join(built, 'index.html'), 1000, 1000);
      yield* fileSystem.utimes(path.join(content, 'page.mdx'), 2000, 2000);

      const failure = yield* Effect.flip(checkBuiltSite(built, [content]));

      assert.strictEqual(failure._tag, 'SiteNotBuilt');
      assert.include(failure.message, 'older than');
      assert.include(failure.message, 'npm run build');
    });
  });

  it.effect('passes when the build is newer than every source, and skips a source folder that is not there', () => {
    return Effect.gen(function* () {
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
      yield* fileSystem.writeFileString(path.join(built, 'index.html'), '<html/>');
      yield* fileSystem.writeFileString(path.join(content, 'page.mdx'), '# Page');
      yield* fileSystem.utimes(path.join(content, 'page.mdx'), 1000, 1000);
      yield* fileSystem.utimes(path.join(built, 'index.html'), 2000, 2000);

      yield* checkBuiltSite(built, [content, path.join(folder, 'examples')]);
    });
  });

  it.effect('leaves the generated pages out of the sources, which the setup of a test run writes after the build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const built = path.join(folder, 'pages');
      const content = path.join(folder, 'content');

      yield* fileSystem.makeDirectory(built, {
        recursive: true,
      });
      yield* fileSystem.makeDirectory(path.join(content, 'docs', 'reference'), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(built, 'index.html'), '<html/>');
      yield* fileSystem.writeFileString(path.join(content, 'docs', 'reference', 'cli.mdx'), '# CLI');
      yield* fileSystem.utimes(path.join(built, 'index.html'), 1000, 1000);
      yield* fileSystem.utimes(path.join(content, 'docs', 'reference', 'cli.mdx'), 2000, 2000);

      yield* checkBuiltSite(built, [content]);
    });
  });

  it.effect('counts a file below examples that is named like a generated page of content', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const built = path.join(folder, 'pages');
      const examples = path.join(folder, 'examples');
      const file = path.join(examples, 'docs', 'reference', 'cli.ts');

      yield* fileSystem.makeDirectory(built, {
        recursive: true,
      });
      yield* fileSystem.makeDirectory(path.dirname(file), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(built, 'index.html'), '<html/>');
      yield* fileSystem.writeFileString(file, 'export {};');
      yield* fileSystem.utimes(path.join(built, 'index.html'), 1000, 1000);
      yield* fileSystem.utimes(file, 2000, 2000);

      const failure = yield* Effect.flip(checkBuiltSite(built, [examples]));

      assert.include(failure.message, 'older than');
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
});
