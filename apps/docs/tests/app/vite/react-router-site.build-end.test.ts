import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { docsBuildEnd } from '#src/app/vite/react-router-site.ts';
import { recordSourcesAtStart } from '#src/app/vite/source-record-plugin.ts';
import { changedSinceBuild } from '#src/shared/lib/site-hashes.ts';
import { decodeProjectMetadata, PROJECT_METADATA_FILE } from '#src/shared/model/project-metadata.ts';
import { BASE_PATH_FILE, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';
import { PROFILE } from '#tests/fixtures/projects/fixture/apps/docs/src/shared/model/profile.ts';

/**
 * Writes a file with its text, and the folders above it.
 */
const writeText = Effect.fn('writeText')(function* (file: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(file, text);
});

/**
 * The docs app of a project `atlas` in a folder of its own, with one page and with the browser build React Router
 * leaves in `dist/client/` for the base path `/fixture-base/`: the folder of the app and the file of the page.
 */
const builtApp = Effect.fn('builtApp')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const directory = path.join(folder, 'projects', 'atlas', 'apps', 'docs');
  const client = path.join(directory, 'dist', 'client');
  const page = path.join(directory, 'content', 'docs', 'index.mdx');

  yield* writeText(page, '# As the build reads it');
  yield* writeText(path.join(client, 'fixture-base', 'atlas', 'index.html'), '<html/>');
  yield* writeText(path.join(client, 'assets', 'entry.js'), '');
  yield* writeText(path.join(client, 'index.html'), '<html/>');

  return {
    directory,
    page,
  };
});

layer(NodeServices.layer)("The end of a docs app's build", (it) => {
  it.effect('records the base path and the sources the start of the build read and lays the pages out, so a page edited while the build ran counts as changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { directory, page } = yield* builtApp();

      const end = docsBuildEnd({
        basePath: '/fixture-base/',
        directory,
        profile: PROFILE,
      });

      yield* recordSourcesAtStart(directory);
      yield* fileSystem.writeFileString(page, '# Edited while the build ran');
      yield* Effect.promise(end);

      const changed = yield* changedSinceBuild(path.join(directory, 'dist', SOURCE_HASHES_FILE), directory);
      const basePath = yield* fileSystem.readFileString(path.join(directory, 'dist', BASE_PATH_FILE));
      const laidOut = yield* fileSystem.exists(path.join(directory, 'dist', 'pages', 'index.html'));

      assert.strictEqual(basePath, '/fixture-base/');
      assert.deepStrictEqual(changed, Option.some('content/docs/index.mdx'));
      assert.isTrue(laidOut);
    });
  });

  it.effect('writes the release the docs cover beside the pages: the package the profile names, at the version of its manifest', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { directory } = yield* builtApp();
      const root = path.join(directory, '..', '..', '..', '..');

      yield* writeText(path.join(root, 'package.json'), '{"workspaces":["projects/*/packages/*"]}');
      yield* writeText(path.join(root, 'projects', 'atlas', 'packages', 'atlas', 'package.json'), '{"name":"@acme/atlas","version":"3.1.0"}');

      const end = docsBuildEnd({
        basePath: '/fixture-base/',
        directory,
        profile: {
          ...PROFILE,
          package: '@acme/atlas',
        },
      });

      yield* recordSourcesAtStart(directory);
      yield* Effect.promise(end);

      const text = yield* fileSystem.readFileString(path.join(directory, 'dist', PROJECT_METADATA_FILE));
      const metadata = yield* decodeProjectMetadata(text);

      assert.deepStrictEqual(metadata.release, {
        package: '@acme/atlas',
        version: '3.1.0',
      });
    });
  });

  it.effect('reads nothing when the configuration is loaded, and fails before it lays anything out when the build read no sources', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { directory } = yield* builtApp();

      const end = docsBuildEnd({
        basePath: '/fixture-base/',
        directory,
        profile: PROFILE,
      });

      const started = yield* fileSystem.exists(path.join(directory, '.react-router'));

      const failure = yield* Effect.tryPromise({
        catch: thrownText,
        try: end,
      }).pipe(Effect.flip);

      const laidOut = yield* fileSystem.exists(path.join(directory, 'dist', 'pages'));

      assert.isFalse(started);
      assert.include(failure, 'ended without the hashes of its sources');
      assert.isFalse(laidOut);
    });
  });
});
